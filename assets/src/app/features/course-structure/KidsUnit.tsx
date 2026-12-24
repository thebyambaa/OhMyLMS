import { Button, Dropdown, SelectControl } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Link } from 'react-router-dom';
import {
	COLORS,
	DECORATIONS,
	KidsPicture,
	KidsStepFace,
	KidsStepView,
	KidsUnitView,
	SHAPES,
	gridPlace,
} from '../../components/kids-map/KidsMapView';
import { COLUMNS, toCell } from '../../components/kids-map/layout';
import { rememberCourse } from '../../lib/courseReturn';
import { openEditor } from './kidsEditor';
import { cellKey, decorKey, type Decor, type UnitLook } from './kidsLayout';
import type { Activity, Unit } from './model';
import { unitKey } from './reorder';
import { dragStyle, type DragState, type useDragMove } from './useDragMove';

import './KidsUnit.css';

const colorName = ( color: string ) =>
	( {
		pink: __( 'Pink', 'ohmylms' ),
		orange: __( 'Orange', 'ohmylms' ),
		green: __( 'Green', 'ohmylms' ),
		purple: __( 'Purple', 'ohmylms' ),
		blue: __( 'Blue', 'ohmylms' ),
		teal: __( 'Teal', 'ohmylms' ),
	} )[ color ] ?? color;
const shapeName = ( shape: string ) =>
	( {
		round: __( 'Round', 'ohmylms' ),
		square: __( 'Square', 'ohmylms' ),
		hexagon: __( 'Hexagon', 'ohmylms' ),
		star: __( 'Star', 'ohmylms' ),
	} )[ shape ] ?? shape;
const pictureName = ( kind: string ) =>
	( {
		owl: __( 'Owl', 'ohmylms' ),
		frog: __( 'Frog', 'ohmylms' ),
		turtle: __( 'Turtle', 'ohmylms' ),
		butterfly: __( 'Butterfly', 'ohmylms' ),
		tree: __( 'Tree', 'ohmylms' ),
		flower: __( 'Flower', 'ohmylms' ),
		rocket: __( 'Rocket', 'ohmylms' ),
		star: __( 'Shining star', 'ohmylms' ),
	} )[ kind ] ?? kind;

/**
 * One lesson or other activity as a step on the map.
 *
 * @param props          Component props.
 * @param props.position
 * @param props.surface
 * @param props.item     Placement.
 * @param props.number   Step number the child sees.
 * @param props.items    Placements of the same unit, in order.
 * @param props.units    All units, to move the step to another one.
 * @param props.unit     Unit of the step.
 * @param props.course   Course ID, so editors can lead back here.
 * @param props.drag     Current pointer drag.
 * @param props.handle   Pointer handlers for dragging.
 * @param props.onMove   Moves the step; see `dropOn`.
 * @param props.onRename Saves a new lesson or quiz title; resolves to false when it fails.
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
	surface,
	position,
	onMove,
	onRename,
	onRemove,
}: {
	position: number;
	surface: ReturnType< typeof useDragMove >[ 'surface' ];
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
			position={ position }
			quiz={ 'quiz' === item.type }
			{ ...surface( item.id ) }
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
						aria-label={
							'quiz' === item.type
								? __( 'Quiz title', 'ohmylms' )
								: __( 'Lesson title', 'ohmylms' )
						}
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
				{ written && (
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
 * @param props.surface   Pointer handlers for dragging a whole step.
 * @param props.path      Grid positions of the steps.
 * @param props.decor     Decorations of the unit.
 * @param props.pictures  Grid positions of the decorations.
 * @param props.look      Chosen color and shape.
 * @param props.onLook    Changes color or shape.
 * @param props.onDecor   Adds a decoration at a position, or removes one by its index.
 */
export function KidsUnit( {
	unit,
	units,
	items,
	first,
	course,
	drag,
	handle,
	surface,
	path,
	decor,
	pictures,
	look,
	onLook,
	onDecor,
	onChange,
	onReorder,
	onRename,
	onAdd,
	onDelete,
	onDetach,
}: {
	surface: ReturnType< typeof useDragMove >[ 'surface' ];
	path: number[];
	decor: ( Decor & { index: number } )[];
	pictures: number[];
	look: UnitLook;
	onLook: ( patch: UnitLook ) => void;
	onDecor: (
		change: { add: string; at: number } | { remove: number }
	) => void;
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
	// One spare row under the last one, to drag things further down.
	const rows = toCell( Math.max( 0, ...path, ...pictures ) ).row + 2;
	const free = Array.from(
		{ length: rows * COLUMNS },
		( _, position ) => position
	).filter(
		( position ) =>
			! path.includes( position ) && ! pictures.includes( position )
	);
	return (
		<KidsUnitView
			color={ look.color }
			shape={ look.shape }
			path={ path }
			rows={ rows }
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
						<Dropdown
							renderToggle={ ( { isOpen, onToggle } ) => (
								<Button
									size="small"
									icon="art"
									label={ __(
										'Chapter color and shape',
										'ohmylms'
									) }
									aria-expanded={ isOpen }
									onClick={ onToggle }
								/>
							) }
							renderContent={ () => (
								<div className="oml-kids-look">
									<div
										className="oml-kids-look-colors"
										role="group"
										aria-label={ __( 'Color', 'ohmylms' ) }
									>
										{ COLORS.map( ( color ) => (
											<button
												key={ color }
												type="button"
												className={ `oml-kids-swatch is-${ color }` }
												aria-label={ colorName(
													color
												) }
												aria-pressed={
													look.color === color
												}
												onClick={ () =>
													onLook( { color } )
												}
											/>
										) ) }
									</div>
									<SelectControl< string >
										__nextHasNoMarginBottom
										label={ __( 'Step shape', 'ohmylms' ) }
										value={ look.shape ?? 'round' }
										options={ SHAPES.map( ( shape ) => ( {
											value: shape,
											label: shapeName( shape ),
										} ) ) }
										onChange={ ( shape ) =>
											onLook( { shape } )
										}
									/>
								</div>
							) }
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
					surface={ surface }
					position={ path[ index ]! }
					onMove={ onReorder }
					onRename={ onRename }
					onRemove={ () => onDetach( item ) }
				/>
			) ) }
			{ decor.map( ( row, spot ) => (
				<li
					key={ decorKey( row.index ) }
					className="oml-kids-decor"
					data-oml-drop={ decorKey( row.index ) }
					{ ...surface( decorKey( row.index ) ) }
					style={ {
						...gridPlace( pictures[ spot ]! ),
						...dragStyle( drag, decorKey( row.index ) ),
					} }
				>
					<KidsPicture kind={ row.kind } />
					<Button
						className="oml-kids-builder-remove"
						size="small"
						icon="no-alt"
						label={ sprintf(
							/* translators: %s: picture name. */
							__( 'Remove %s', 'ohmylms' ),
							pictureName( row.kind )
						) }
						onClick={ () => onDecor( { remove: row.index } ) }
					/>
				</li>
			) ) }
			{ free.map( ( position ) => (
				<li
					key={ position }
					className="oml-kids-cell"
					data-oml-drop={ cellKey( unit.id, position ) }
					style={ {
						...gridPlace( position ),
						...dragStyle( drag, cellKey( unit.id, position ) ),
					} }
				>
					<Dropdown
						renderToggle={ ( { isOpen, onToggle } ) => (
							<Button
								size="small"
								icon="smiley"
								label={ sprintf(
									/* translators: 1: row, 2: column, 3: unit name. */
									__(
										'Add a picture at row %1$d, column %2$d of %3$s',
										'ohmylms'
									),
									toCell( position ).row + 1,
									toCell( position ).col + 1,
									unitName
								) }
								aria-expanded={ isOpen }
								onClick={ onToggle }
							/>
						) }
						renderContent={ ( { onClose } ) => (
							<div className="oml-kids-look-pictures">
								{ Object.keys( DECORATIONS ).map( ( kind ) => (
									<Button
										key={ kind }
										label={ pictureName( kind ) }
										onClick={ () => {
											onDecor( {
												add: kind,
												at: position,
											} );
											onClose();
										} }
									>
										{ DECORATIONS[ kind ] }
									</Button>
								) ) }
							</div>
						) }
					/>
				</li>
			) ) }
		</KidsUnitView>
	);
}
