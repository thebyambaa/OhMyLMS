/** @jsx createElement */
import { createElement, useEffect, useRef, useState } from '@wordpress/element';
import { InspectorControls } from '@wordpress/block-editor';
import {
	BaseControl,
	Button,
	Notice,
	PanelBody,
	SelectControl,
	TextControl,
	TextareaControl,
	ToggleControl,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import {
	CHART_KINDS,
	CLOCK_SNAPS,
	FRACTION_SHAPES,
	LANGUAGE_MODES,
	MAX_GROUP_WORDS,
	MAX_GROUPS,
	MAX_ITEMS,
	MAX_PAIRS,
	MAX_PARTS,
	MAX_POINTS,
	SHAPES,
	UNITS,
	normalizeActivity,
	tooShort,
} from './activities.mjs';

/**
 * Numeric field that keeps the raw text while typing and saves finite numbers only.
 *
 * @param {Object}                props          Field properties.
 * @param {string}                props.label    Field label.
 * @param {number}                props.value    Saved number.
 * @param {function(number):void} props.onChange Save a number.
 * @param {number}                props.min      Smallest value.
 * @param {number}                props.max      Largest value.
 * @return {Element} Control.
 */
function NumberField( { label, value, onChange, min, max } ) {
	return (
		<TextControl
			label={ label }
			type="number"
			min={ min }
			max={ max }
			value={ String( value ) }
			onChange={ ( text ) => {
				if ( text !== '' && Number.isFinite( Number( text ) ) ) {
					onChange( Number( text ) );
				}
			} }
		/>
	);
}

/**
 * Text that is saved when the author leaves the field, so a half-typed list is never rewritten.
 *
 * @param {Object}                              props           Field properties.
 * @param {string}                              props.label     Field label.
 * @param {string}                              props.help      Help text.
 * @param {string}                              props.value     Saved text.
 * @param {function(string):(string|undefined)} props.onCommit  Save the text. A returned string says why it was not.
 * @param {boolean}                             props.multiline Use a textarea.
 * @return {Element} Control.
 */
function CommitText( { label, help, value, onCommit, multiline } ) {
	const [ draft, setDraft ] = useState( value );
	useEffect( () => setDraft( value ), [ value ] );
	const [ warning, setWarning ] = useState( '' );
	const Control = multiline ? TextareaControl : TextControl;
	return (
		<>
			<Control
				label={ label }
				help={ help }
				value={ draft }
				onChange={ ( text ) => {
					setWarning( '' );
					setDraft( text );
				} }
				onBlur={ () => {
					// Show what was saved: text the contract rejects must not linger in the field.
					setDraft( value );
					const reply = onCommit( draft );
					setWarning( typeof reply === 'string' ? reply : '' );
				} }
			/>
			{ warning && (
				<Notice status="warning" isDismissible={ false }>
					{ warning }
				</Notice>
			) }
		</>
	);
}

/**
 * The instruction shown above any activity.
 *
 * @param {Object}                props          Field properties.
 * @param {string}                props.value    Saved instruction.
 * @param {function(string):void} props.onCommit Save the instruction.
 * @return {Element} Control.
 */
export function InstructionField( { value, onCommit } ) {
	return (
		<CommitText
			label={ __( 'Instruction', 'ohmylms' ) }
			help={ __(
				'Optional. Tells learners what to do; shown above the activity.',
				'ohmylms'
			) }
			value={ value || '' }
			onCommit={ onCommit }
		/>
	);
}

/**
 * A list edited row by row. Rows that are not finished stay in the form until they can be saved.
 *
 * @param {Object}                       props          Properties.
 * @param {string}                       props.label    Name of the list.
 * @param {string}                       props.help     Help text.
 * @param {Object[]}                     props.rows     Saved rows.
 * @param {Object[]}                     props.fields   `{ key, label, type }` of each column.
 * @param {Object}                       props.blank    A new, empty row.
 * @param {number}                       props.max      Most rows.
 * @param {string}                       props.addLabel Text of the add button.
 * @param {string}                       props.warning  Shown while there are too few finished rows to save.
 * @param {function(Object[]):?Object[]} props.onSave   Save the rows and return them as saved; null when there are too few.
 * @return {Element} Control.
 */
function RowsControl( {
	label,
	help,
	rows,
	fields,
	blank,
	max,
	addLabel,
	warning,
	onSave,
} ) {
	const [ draft, setDraft ] = useState( rows );
	const [ short, setShort ] = useState( false );
	// A change made elsewhere (undo, another tool) replaces the form; our own save does not.
	const saved = useRef( JSON.stringify( rows ) );
	const current = JSON.stringify( rows );
	useEffect( () => {
		if ( current !== saved.current ) {
			saved.current = current;
			setDraft( JSON.parse( current ) );
			setShort( false );
		}
	}, [ current ] );
	const change = ( next ) => {
		setDraft( next );
		const kept = onSave( next );
		if ( kept ) {
			saved.current = JSON.stringify( kept );
		}
		setShort( ! kept );
	};
	return (
		<BaseControl help={ help } __nextHasNoMarginBottom>
			<BaseControl.VisualLabel>{ label }</BaseControl.VisualLabel>
			{ draft.map( ( row, index ) => (
				<div
					key={ index }
					role="group"
					aria-label={ `${ label } ${ index + 1 }` }
					style={ {
						display: 'flex',
						flexWrap: 'wrap',
						alignItems: 'end',
						gap: 6,
						marginBottom: 8,
						paddingBottom: 8,
						borderBottom: '1px solid #e0e0e0',
					} }
				>
					{ fields.map( ( field ) => (
						<div
							key={ field.key }
							style={ {
								flex: field.wide ? '1 0 100%' : '1 1 0',
								minWidth: 0,
							} }
						>
							<TextControl
								label={ field.label }
								type={ field.type || 'text' }
								min={ field.type ? 0 : undefined }
								step={ field.type ? 'any' : undefined }
								value={ String( row[ field.key ] ) }
								onChange={ ( value ) =>
									change(
										draft.map( ( other, position ) =>
											position === index
												? {
														...other,
														[ field.key ]: value,
													}
												: other
										)
									)
								}
								__nextHasNoMarginBottom
							/>
						</div>
					) ) }
					<Button
						icon="trash"
						isDestructive
						label={ sprintf(
							/* translators: %d: row number. */
							__( 'Remove row %d', 'ohmylms' ),
							index + 1
						) }
						disabled={ draft.length <= 2 }
						onClick={ () =>
							change(
								draft.filter(
									( other, position ) => position !== index
								)
							)
						}
					/>
				</div>
			) ) }
			{ draft.length < max && (
				<Button
					variant="secondary"
					icon="plus-alt2"
					onClick={ () => setDraft( [ ...draft, { ...blank } ] ) }
				>
					{ addLabel }
				</Button>
			) }
			{ short && (
				<Notice status="warning" isDismissible={ false }>
					{ warning }
				</Notice>
			) }
		</BaseControl>
	);
}

/**
 * @param {Object[]|undefined} groups Groups with lists of words.
 * @return {Object[]|undefined} The same groups with their words as text, as the form edits them.
 */
const groupRows = ( groups ) =>
	groups?.map( ( { name, words } ) => ( {
		name,
		words: words.join( ', ' ),
	} ) );

const options = ( values, labels = {} ) =>
	values.map( ( value ) => ( {
		value: String( value ),
		label: labels[ value ] || String( value ),
	} ) );

/**
 * The explore or practice choice every language activity has.
 *
 * @param {Object}                config Normalized configuration.
 * @param {function(Object):void} set    Save changes.
 * @return {Element} Control.
 */
function languageMode( config, set ) {
	return (
		<SelectControl
			label={ __( 'Mode', 'ohmylms' ) }
			help={
				config.mode === 'practice'
					? __(
							'Practice has a Check button. The answers are part of the page, so use a question block for marks.',
							'ohmylms'
						)
					: __(
							'Explore has no answers and no checking; learners just move things around.',
							'ohmylms'
						)
			}
			value={ config.mode }
			options={ options( LANGUAGE_MODES, {
				explore: __( 'Explore', 'ohmylms' ),
				practice: __( 'Practice with a Check button', 'ohmylms' ),
			} ) }
			onChange={ ( mode ) => set( { mode } ) }
		/>
	);
}

/**
 * The explore or practice choice of the number line, the fractions and the clock.
 *
 * @param {Object}                config Normalized configuration.
 * @param {function(Object):void} set    Save changes.
 * @return {Element} Control.
 */
function taskMode( config, set ) {
	return (
		<SelectControl
			label={ __( 'Mode', 'ohmylms' ) }
			help={
				config.mode === 'practice'
					? __(
							'Learners get one random task after another and check each answer. Nothing is graded; use a question block for marks.',
							'ohmylms'
						)
					: __(
							'Learners try things freely and see the values.',
							'ohmylms'
						)
			}
			value={ config.mode }
			options={ options( LANGUAGE_MODES, {
				explore: __( 'Explore', 'ohmylms' ),
				practice: __( 'Practice with random tasks', 'ohmylms' ),
			} ) }
			onChange={ ( mode ) => set( { mode } ) }
		/>
	);
}

/**
 * The sidebar panels of every activity other than the function graph.
 *
 * @param {Object}                props          Properties.
 * @param {string}                props.activity Activity type.
 * @param {Object}                props.config   Normalized configuration.
 * @param {function(Object):void} props.save     Save a configuration.
 * @return {Element|null} Panel.
 */
export function ActivitySettings( { activity, config, save } ) {
	const set = ( changes ) =>
		save( normalizeActivity( activity, { ...config, ...changes } ) );
	const toggle = ( key, label ) => (
		<ToggleControl
			label={ label }
			checked={ !! config[ key ] }
			onChange={ ( value ) => set( { [ key ]: value } ) }
		/>
	);
	const setRows = ( changes ) => {
		if ( tooShort( activity, { ...config, ...changes } ) ) {
			return null;
		}
		const next = normalizeActivity( activity, { ...config, ...changes } );
		save( next );
		return next;
	};
	// A list too short to use would be replaced by the sample: keep what the author had.
	const setList = ( changes, warning ) => {
		if ( tooShort( activity, { ...config, ...changes } ) ) {
			return warning;
		}
		set( changes );
	};
	let panel = null;
	switch ( activity ) {
		case 'number-line':
			panel = (
				<PanelBody title={ __( 'Number line', 'ohmylms' ) }>
					{ taskMode( config, set ) }
					<NumberField
						label={ __( 'Smallest number', 'ohmylms' ) }
						value={ config.min }
						onChange={ ( min ) => set( { min } ) }
					/>
					<NumberField
						label={ __( 'Largest number', 'ohmylms' ) }
						value={ config.max }
						onChange={ ( max ) => set( { max } ) }
					/>
					<NumberField
						label={ __( 'Step between ticks', 'ohmylms' ) }
						value={ config.step }
						onChange={ ( step ) => set( { step } ) }
					/>
					<CommitText
						label={ __( 'Start positions', 'ohmylms' ) }
						help={ __(
							'Numbers separated by commas, one per movable point.',
							'ohmylms'
						) }
						value={ config.points.join( ', ' ) }
						onCommit={ ( text ) =>
							set( {
								points: text
									.split( ',' )
									.map( ( part ) => part.trim() )
									.slice( 0, MAX_POINTS ),
							} )
						}
					/>
					{ toggle(
						'snap',
						__( 'Points snap to the ticks', 'ohmylms' )
					) }
				</PanelBody>
			);
			break;
		case 'fractions':
			panel = (
				<PanelBody title={ __( 'Fractions', 'ohmylms' ) }>
					{ taskMode( config, set ) }
					<SelectControl
						label={ __( 'Shape', 'ohmylms' ) }
						value={ config.shape }
						options={ options( FRACTION_SHAPES, {
							bar: __( 'Bar', 'ohmylms' ),
							circle: __( 'Circle', 'ohmylms' ),
						} ) }
						onChange={ ( shape ) => set( { shape } ) }
					/>
					<NumberField
						label={ __( 'Equal parts', 'ohmylms' ) }
						value={ config.parts }
						min={ 1 }
						max={ MAX_PARTS }
						onChange={ ( parts ) => set( { parts } ) }
					/>
					<NumberField
						label={ __( 'Parts shaded at the start', 'ohmylms' ) }
						value={ config.shaded }
						min={ 0 }
						max={ config.parts }
						onChange={ ( shaded ) => set( { shaded } ) }
					/>
					{ toggle(
						'allowParts',
						__(
							'Learners can change the number of parts',
							'ohmylms'
						)
					) }
				</PanelBody>
			);
			break;
		case 'clock':
			panel = (
				<PanelBody title={ __( 'Clock', 'ohmylms' ) }>
					{ taskMode( config, set ) }
					<NumberField
						label={ __( 'Start hour (0 to 23)', 'ohmylms' ) }
						value={ config.hour }
						min={ 0 }
						max={ 23 }
						onChange={ ( hour ) => set( { hour } ) }
					/>
					<NumberField
						label={ __( 'Start minute (0 to 59)', 'ohmylms' ) }
						value={ config.minute }
						min={ 0 }
						max={ 59 }
						onChange={ ( minute ) => set( { minute } ) }
					/>
					<SelectControl
						label={ __(
							'Minute hand moves in steps of',
							'ohmylms'
						) }
						value={ String( config.snap ) }
						options={ options( CLOCK_SNAPS ) }
						onChange={ ( snap ) => set( { snap: Number( snap ) } ) }
					/>
					{ toggle(
						'showDigital',
						__( 'Show the digital time', 'ohmylms' )
					) }
					{ toggle(
						'format24',
						__( 'Use the 24-hour clock', 'ohmylms' )
					) }
				</PanelBody>
			);
			break;
		case 'converter':
			panel = (
				<PanelBody title={ __( 'Unit converter', 'ohmylms' ) }>
					<SelectControl
						label={ __( 'Quantity', 'ohmylms' ) }
						value={ config.quantity }
						options={ options( Object.keys( UNITS ), {
							length: __( 'Length', 'ohmylms' ),
							mass: __( 'Mass', 'ohmylms' ),
							time: __( 'Time', 'ohmylms' ),
							volume: __( 'Volume', 'ohmylms' ),
						} ) }
						onChange={ ( quantity ) =>
							// The default units of the new quantity apply.
							save(
								normalizeActivity( activity, {
									...config,
									quantity,
									from: '',
									to: '',
								} )
							)
						}
					/>
					<SelectControl
						label={ __( 'Convert from', 'ohmylms' ) }
						value={ config.from }
						options={ options(
							Object.keys( UNITS[ config.quantity ] )
						) }
						onChange={ ( from ) => set( { from } ) }
					/>
					<SelectControl
						label={ __( 'Convert to', 'ohmylms' ) }
						value={ config.to }
						options={ options(
							Object.keys( UNITS[ config.quantity ] )
						) }
						onChange={ ( to ) => set( { to } ) }
					/>
					<NumberField
						label={ __( 'Start amount', 'ohmylms' ) }
						value={ config.value }
						onChange={ ( value ) => set( { value } ) }
					/>
					{ toggle(
						'allowQuantity',
						__( 'Learners can change the quantity', 'ohmylms' )
					) }
				</PanelBody>
			);
			break;
		case 'chart':
			panel = (
				<PanelBody title={ __( 'Chart', 'ohmylms' ) }>
					<SelectControl
						label={ __( 'Kind', 'ohmylms' ) }
						value={ config.kind }
						options={ options( CHART_KINDS, {
							bar: __( 'Bar chart', 'ohmylms' ),
							pie: __( 'Pie chart', 'ohmylms' ),
							line: __( 'Line chart', 'ohmylms' ),
						} ) }
						onChange={ ( kind ) => set( { kind } ) }
					/>
					<CommitText
						label={ __( 'Title', 'ohmylms' ) }
						value={ config.title }
						onCommit={ ( title ) => set( { title } ) }
					/>
					<RowsControl
						label={ __( 'Data', 'ohmylms' ) }
						rows={ config.items }
						fields={ [
							{ key: 'label', label: __( 'Label', 'ohmylms' ) },
							{
								key: 'value',
								label: __( 'Value', 'ohmylms' ),
								type: 'number',
							},
						] }
						blank={ { label: '', value: 1 } }
						max={ MAX_ITEMS }
						addLabel={ __( 'Add row', 'ohmylms' ) }
						onSave={ ( items ) => setRows( { items } )?.items }
					/>
					{ toggle(
						'allowEdit',
						__( 'Learners can change the numbers', 'ohmylms' )
					) }
					{ toggle(
						'allowKind',
						__( 'Learners can switch the kind of chart', 'ohmylms' )
					) }
				</PanelBody>
			);
			break;
		case 'geometry':
			panel = (
				<PanelBody title={ __( 'Geometry', 'ohmylms' ) }>
					<SelectControl
						label={ __( 'Shape', 'ohmylms' ) }
						value={ config.shape }
						options={ options( SHAPES, {
							triangle: __( 'Triangle', 'ohmylms' ),
							quadrilateral: __( 'Four-sided shape', 'ohmylms' ),
							circle: __( 'Circle', 'ohmylms' ),
							angle: __( 'Angle', 'ohmylms' ),
						} ) }
						onChange={ ( shape ) => set( { shape } ) }
					/>
					{ toggle(
						'snap',
						__( 'Corners snap to the grid', 'ohmylms' )
					) }
					{ toggle(
						'showMeasures',
						__( 'Show lengths, angles and area', 'ohmylms' )
					) }
				</PanelBody>
			);
			break;
		case 'word-sort':
			panel = (
				<PanelBody title={ __( 'Word sort', 'ohmylms' ) }>
					<RowsControl
						label={ __( 'Groups and words', 'ohmylms' ) }
						help={ __(
							'Two to four groups. Separate the words with commas, up to eight in a group.',
							'ohmylms'
						) }
						rows={ groupRows( config.groups ) }
						fields={ [
							{
								key: 'name',
								label: __( 'Group name', 'ohmylms' ),
								wide: true,
							},
							{ key: 'words', label: __( 'Words', 'ohmylms' ) },
						] }
						blank={ { name: '', words: '' } }
						max={ MAX_GROUPS }
						addLabel={ __( 'Add group', 'ohmylms' ) }
						warning={ __(
							'Not saved yet: at least two groups need words.',
							'ohmylms'
						) }
						onSave={ ( groups ) =>
							groupRows(
								setRows( {
									groups: groups.map( ( group ) => ( {
										name: group.name,
										words: group.words
											.split( ',' )
											.filter( ( word ) => word.trim() )
											.slice( 0, MAX_GROUP_WORDS ),
									} ) ),
								} )?.groups
							)
						}
					/>
					{ languageMode( config, set ) }
				</PanelBody>
			);
			break;
		case 'sentence-builder':
			panel = (
				<PanelBody title={ __( 'Sentence builder', 'ohmylms' ) }>
					<CommitText
						label={ __( 'Correct sentence', 'ohmylms' ) }
						help={ __(
							'Learners get its words mixed up. Up to 16 words.',
							'ohmylms'
						) }
						value={ config.sentence }
						onCommit={ ( sentence ) =>
							setList(
								{ sentence },
								__(
									'Not saved: the sentence needs at least two words. Your previous sentence is back.',
									'ohmylms'
								)
							)
						}
					/>
					<CommitText
						multiline
						label={ __( 'Other correct orders', 'ohmylms' ) }
						help={ __(
							'Optional, one per line, up to five. Use the same words; capital letters do not matter.',
							'ohmylms'
						) }
						value={ ( config.alternatives || [] ).join( '\n' ) }
						onCommit={ ( value ) =>
							set( { alternatives: value.split( '\n' ) } )
						}
					/>
					{ languageMode( config, set ) }
				</PanelBody>
			);
			break;
		case 'match-pairs':
			panel = (
				<PanelBody title={ __( 'Match pairs', 'ohmylms' ) }>
					<RowsControl
						label={ __( 'Pairs', 'ohmylms' ) }
						help={ __(
							'Two to eight pairs. Learners get the partners mixed up.',
							'ohmylms'
						) }
						rows={ config.pairs }
						fields={ [
							{ key: 'left', label: __( 'Word', 'ohmylms' ) },
							{ key: 'right', label: __( 'Partner', 'ohmylms' ) },
						] }
						blank={ { left: '', right: '' } }
						max={ MAX_PAIRS }
						addLabel={ __( 'Add pair', 'ohmylms' ) }
						warning={ __(
							'Not saved yet: at least two pairs need both words.',
							'ohmylms'
						) }
						onSave={ ( pairs ) => setRows( { pairs } )?.pairs }
					/>
					{ languageMode( config, set ) }
				</PanelBody>
			);
			break;
		default:
			return null;
	}
	return <InspectorControls key={ activity }>{ panel }</InspectorControls>;
}
