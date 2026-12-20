import { visualAnswer, widgetAnswer } from './visualAnswer.mjs';
import {
	createElement,
	Fragment,
	useEffect,
	useRef,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import {
	Button,
	CheckboxControl,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import {
	PLACE_VALUES,
	addCategory,
	formatPoints,
	parseAmounts,
	parsePoints,
	removeCategory,
} from './interactiveModel.mjs';
import { numberOrFormula } from './formulaInput.mjs';

/** @typedef {import('./editorTypes').Data} Data */
/** @typedef {import('./editorTypes').OnPatch} OnPatch */

/**
 * Min, max, step and the correct value on a scale: number line and jug.
 * @param {Object}  root0
 * @param {Data}    root0.value
 * @param {OnPatch} root0.onChange
 * @param {boolean} [root0.jug]
 */
function ScaleEditor( { value, onChange, jug } ) {
	return (
		<div className="ohmylms-interactive-editor">
			<div className="ohmylms-interactive-row">
				<TextControl
					label={ __( 'Minimum', 'ohmylms' ) }
					{ ...numberOrFormula( value.min, ( min ) =>
						onChange( {
							min,
						} )
					) }
				/>
				<TextControl
					label={ __( 'Maximum', 'ohmylms' ) }
					{ ...numberOrFormula( value.max, ( max ) =>
						onChange( {
							max,
						} )
					) }
				/>
				<TextControl
					label={
						jug
							? __( 'Minor tick', 'ohmylms' )
							: __( 'Tick step', 'ohmylms' )
					}
					{ ...numberOrFormula(
						value.step,
						( step ) =>
							onChange( {
								step,
							} ),
						{
							min: 0,
						}
					) }
				/>
			</div>
			<div className="ohmylms-interactive-row">
				<TextControl
					label={ __( 'Correct value', 'ohmylms' ) }
					help={ __(
						'Randomized question? Use a formula such as {{a+b}}.',
						'ohmylms'
					) }
					{ ...numberOrFormula( value.target, ( target ) =>
						onChange( {
							target,
						} )
					) }
				/>
				<TextControl
					label={ __( 'Accepted distance', 'ohmylms' ) }
					help={
						jug
							? __( 'Empty means one minor tick.', 'ohmylms' )
							: __( 'Empty means half a tick.', 'ohmylms' )
					}
					{ ...numberOrFormula(
						value.tolerance,
						( tolerance ) =>
							onChange( {
								tolerance,
							} ),
						{
							min: 0,
						}
					) }
				/>
				{ ! jug && (
					<TextControl
						label={ __( 'Snap to', 'ohmylms' ) }
						help={ __( 'Empty means the tick step.', 'ohmylms' ) }
						{ ...numberOrFormula(
							value.snap,
							( snap ) =>
								onChange( {
									snap,
								} ),
							{
								min: 0,
							}
						) }
					/>
				) }
				{ jug && (
					<TextControl
						label={ __( 'Unit', 'ohmylms' ) }
						value={ value.unit || '' }
						onChange={ ( unit ) =>
							onChange( {
								unit,
							} )
						}
					/>
				) }
			</div>
		</div>
	);
}
/** @param {{value: Data, onChange: OnPatch}} props */
export const NumberLineEditor = ( props ) => <ScaleEditor { ...props } />;
/** @param {{value: Data, onChange: OnPatch}} props */
export const FillLevelEditor = ( props ) => <ScaleEditor { ...props } jug />;

/**
 * Equal parts of a bar, grid or circle and how many must be shaded.
 * @param {Object}  root0
 * @param {Data}    root0.value
 * @param {OnPatch} root0.onChange
 */
export function ShadeModelEditor( { value, onChange } ) {
	return (
		<div className="ohmylms-interactive-editor ohmylms-interactive-row">
			<SelectControl
				label={ __( 'Shape', 'ohmylms' ) }
				value={ value.shape || 'bar' }
				options={ [
					{
						value: 'bar',
						label: __( 'Bar', 'ohmylms' ),
					},
					{
						value: 'grid',
						label: __( 'Grid', 'ohmylms' ),
					},
					{
						value: 'circle',
						label: __( 'Circle', 'ohmylms' ),
					},
				] }
				onChange={ ( shape ) =>
					onChange( {
						shape,
					} )
				}
			/>
			<TextControl
				label={ __( 'Equal parts', 'ohmylms' ) }
				{ ...numberOrFormula(
					value.parts,
					( parts ) =>
						onChange( {
							parts,
						} ),
					{
						min: 2,
						max: 100,
					}
				) }
			/>
			{ value.shape === 'grid' && (
				<TextControl
					label={ __( 'Columns', 'ohmylms' ) }
					{ ...numberOrFormula(
						value.cols,
						( cols ) =>
							onChange( {
								cols,
							} ),
						{
							min: 1,
						}
					) }
				/>
			) }
			<TextControl
				label={ __( 'Parts to shade', 'ohmylms' ) }
				help={ __(
					'Any parts count; the learner may shade any of them.',
					'ohmylms'
				) }
				{ ...numberOrFormula(
					value.answer,
					( answer ) =>
						onChange( {
							answer,
						} ),
					{
						min: 0,
					}
				) }
			/>
		</div>
	);
}

/**
 * Number to build and the place values on offer.
 * @param {Object}  root0
 * @param {Data}    root0.value
 * @param {OnPatch} root0.onChange
 */
export function CountBlocksEditor( { value, onChange } ) {
	const places = value.places || [];
	return (
		<div className="ohmylms-interactive-editor">
			<fieldset className="ohmylms-interactive-row">
				<legend>{ __( 'Blocks on offer', 'ohmylms' ) }</legend>
				{ Object.keys( PLACE_VALUES ).map( ( place ) => (
					<CheckboxControl
						key={ place }
						label={ place }
						checked={ places.includes( place ) }
						onChange={ ( on ) =>
							onChange( {
								places: Object.keys( PLACE_VALUES ).filter(
									( p ) =>
										p === place ? on : places.includes( p )
								),
							} )
						}
					/>
				) ) }
			</fieldset>
			<div className="ohmylms-interactive-row">
				<TextControl
					label={ __( 'Number to build', 'ohmylms' ) }
					{ ...numberOrFormula(
						value.target,
						( target ) =>
							onChange( {
								target,
							} ),
						{
							min: 1,
							step: 1,
						}
					) }
				/>
				<TextControl
					label={ __( 'Most blocks of one kind', 'ohmylms' ) }
					{ ...numberOrFormula(
						value.max_per_place,
						( _maxPerPlace ) =>
							onChange( {
								max_per_place: _maxPerPlace,
							} ),
						{
							min: 1,
							max: 50,
							step: 1,
						}
					) }
				/>
			</div>
			<CheckboxControl
				label={ __(
					'Require standard form (at most 9 of any kind, so 243 cannot be 1 hundred and 14 tens)',
					'ohmylms'
				) }
				checked={ !! value.canonical }
				onChange={ ( canonical ) =>
					onChange( {
						canonical,
					} )
				}
			/>
		</div>
	);
}

/**
 * Target time and how exact the learner must be.
 * @param {Object}  root0
 * @param {Data}    root0.value
 * @param {OnPatch} root0.onChange
 */
export function SetClockEditor( { value, onChange } ) {
	return (
		<div className="ohmylms-interactive-editor">
			<div className="ohmylms-interactive-row">
				<TextControl
					label={ __( 'Hour (1–12)', 'ohmylms' ) }
					{ ...numberOrFormula(
						value.hour,
						( hour ) =>
							onChange( {
								hour,
							} ),
						{
							min: 1,
							max: 12,
							step: 1,
						}
					) }
				/>
				<TextControl
					label={ __( 'Minutes (0–59)', 'ohmylms' ) }
					{ ...numberOrFormula(
						value.minute,
						( minute ) =>
							onChange( {
								minute,
							} ),
						{
							min: 0,
							max: 59,
							step: 1,
						}
					) }
				/>
				<TextControl
					label={ __( 'Accepted error (minutes)', 'ohmylms' ) }
					{ ...numberOrFormula(
						value.tolerance,
						( tolerance ) =>
							onChange( {
								tolerance,
							} ),
						{
							min: 0,
							step: 1,
						}
					) }
				/>
				<SelectControl
					label={ __( 'Hand moves in steps of', 'ohmylms' ) }
					value={ String( value.snap || 1 ) }
					options={
						/** @type {{value: string, label: string}[]} */ ( [
							{
								value: '1',
								label: __( '1 minute', 'ohmylms' ),
							},
							{
								value: '5',
								label: __( '5 minutes', 'ohmylms' ),
							},
							{
								value: '15',
								label: __( '15 minutes', 'ohmylms' ),
							},
						] )
					}
					onChange={ ( snap ) =>
						onChange( {
							snap: Number( snap ),
						} )
					}
				/>
			</div>
			<CheckboxControl
				label={ __(
					'Show the digital time while the learner sets the hands',
					'ohmylms'
				) }
				checked={ !! value.show_digital }
				onChange={ ( _showDigital ) =>
					onChange( {
						show_digital: _showDigital,
					} )
				}
			/>
		</div>
	);
}

/**
 * Bills and coins on offer and the amount to make.
 * @param {Object}  root0
 * @param {Data}    root0.value
 * @param {OnPatch} root0.onChange
 */
export function MakeAmountEditor( { value, onChange } ) {
	return (
		<div className="ohmylms-interactive-editor ohmylms-interactive-row">
			<TextControl
				label={ __(
					'Bills and coins (separated by commas)',
					'ohmylms'
				) }
				value={ ( value.denominations || [] ).join( ', ' ) }
				onChange={ ( text ) =>
					onChange( {
						denominations: parseAmounts( text ),
					} )
				}
			/>
			<TextControl
				label={ __( 'Currency symbol', 'ohmylms' ) }
				value={ value.symbol || '' }
				onChange={ ( symbol ) =>
					onChange( {
						symbol,
					} )
				}
			/>
			<TextControl
				label={ __( 'Amount to make', 'ohmylms' ) }
				{ ...numberOrFormula(
					value.target,
					( target ) =>
						onChange( {
							target,
						} ),
					{
						min: 1,
						step: 1,
					}
				) }
			/>
		</div>
	);
}

/**
 * Bars, their labels and the heights the learner has to draw.
 * @param {Object}  root0
 * @param {Data}    root0.value
 * @param {OnPatch} root0.onChange
 */
export function BuildChartEditor( { value, onChange } ) {
	/** @type {Data[]} */
	const categories = value.categories || [];
	const moveBar = (
		/** @type {number} */ index,
		/** @type {number} */ offset
	) => {
		const next = [ ...categories ];
		next.splice( index + offset, 0, ...next.splice( index, 1 ) );
		onChange( { categories: next } );
	};
	const setCategory = (
		/** @type {string} */ id,
		/** @type {Data} */ patch
	) =>
		onChange( {
			categories: categories.map( ( category ) =>
				category.id === id
					? {
							...category,
							...patch,
						}
					: category
			),
		} );
	return (
		<div className="ohmylms-interactive-editor">
			<div className="ohmylms-interactive-row">
				<TextControl
					label={ __( 'Chart maximum', 'ohmylms' ) }
					{ ...numberOrFormula(
						value.max,
						( max ) =>
							onChange( {
								max,
							} ),
						{
							min: 1,
						}
					) }
				/>
				<TextControl
					label={ __( 'Step', 'ohmylms' ) }
					{ ...numberOrFormula(
						value.step,
						( step ) =>
							onChange( {
								step,
							} ),
						{
							min: 0,
						}
					) }
				/>
				<TextControl
					label={ __( 'Unit (optional)', 'ohmylms' ) }
					value={ value.unit || '' }
					onChange={ ( unit ) =>
						onChange( {
							unit,
						} )
					}
				/>
			</div>
			{ categories.map( ( category, index ) => (
				<div key={ category.id } className="ohmylms-interactive-row">
					<TextControl
						label={ sprintf(
							/* translators: %d: bar number. */ __(
								'Bar %d label',
								'ohmylms'
							),
							index + 1
						) }
						value={ category.label || '' }
						onChange={ ( label ) =>
							setCategory( category.id, {
								label,
							} )
						}
					/>
					<TextControl
						label={ __( 'Correct height', 'ohmylms' ) }
						{ ...numberOrFormula(
							value.values?.[ category.id ],
							( height ) =>
								onChange( {
									values: {
										...value.values,
										[ category.id ]: height,
									},
								} )
						) }
					/>
					<div style={ { display: 'flex' } }>
						<Button
							icon="arrow-left-alt2"
							label={ __( 'Move bar left', 'ohmylms' ) }
							disabled={ ! index }
							onClick={ () => moveBar( index, -1 ) }
						/>
						<Button
							icon="arrow-right-alt2"
							label={ __( 'Move bar right', 'ohmylms' ) }
							disabled={ index === categories.length - 1 }
							onClick={ () => moveBar( index, 1 ) }
						/>
					</div>
					<Button
						isDestructive
						variant="tertiary"
						disabled={ categories.length <= 1 }
						onClick={ () =>
							onChange( removeCategory( value, category.id ) )
						}
					>
						{ __( 'Remove bar', 'ohmylms' ) }
					</Button>
				</div>
			) ) }
			<Button
				variant="secondary"
				onClick={ () => onChange( addCategory( value ) ) }
			>
				{ __( 'Add bar', 'ohmylms' ) }
			</Button>
			<CheckboxControl
				label={ __(
					'Show the data as a table above the chart',
					'ohmylms'
				) }
				help={ __(
					'Turn this off when the question text gives the data, so the table does not reveal the answer.',
					'ohmylms'
				) }
				checked={ !! value.show_table }
				onChange={ ( _showTable ) =>
					onChange( {
						show_table: _showTable,
					} )
				}
			/>
		</div>
	);
}

/**
 * Grid size and the conditions the chosen squares must meet.
 * @param {Object}  root0
 * @param {Data}    root0.value
 * @param {OnPatch} root0.onChange
 */
export function GridBuildEditor( { value, onChange } ) {
	const constraints = value.constraints || {};
	const set = ( /** @type {Data} */ patch ) =>
		onChange( {
			constraints: Object.fromEntries(
				Object.entries( {
					...constraints,
					...patch,
				} ).filter( ( [ , v ] ) => v !== undefined && v !== false )
			),
		} );
	return (
		<div className="ohmylms-interactive-editor">
			<div className="ohmylms-interactive-row">
				<TextControl
					label={ __( 'Rows', 'ohmylms' ) }
					{ ...numberOrFormula(
						value.rows,
						( rows ) =>
							onChange( {
								rows,
							} ),
						{
							min: 1,
							max: 20,
							step: 1,
						}
					) }
				/>
				<TextControl
					label={ __( 'Columns', 'ohmylms' ) }
					{ ...numberOrFormula(
						value.cols,
						( cols ) =>
							onChange( {
								cols,
							} ),
						{
							min: 1,
							max: 20,
							step: 1,
						}
					) }
				/>
			</div>
			<p>
				{ __(
					'The learner must choose squares that meet all of these:',
					'ohmylms'
				) }
			</p>
			<div className="ohmylms-interactive-row">
				<TextControl
					label={ __( 'Area (squares)', 'ohmylms' ) }
					{ ...numberOrFormula(
						constraints.area,
						( area ) =>
							set( {
								area,
							} ),
						{
							min: 1,
							step: 1,
						}
					) }
				/>
				<TextControl
					label={ __( 'Perimeter', 'ohmylms' ) }
					{ ...numberOrFormula(
						constraints.perimeter,
						( perimeter ) =>
							set( {
								perimeter,
							} ),
						{
							min: 1,
							step: 1,
						}
					) }
				/>
			</div>
			<CheckboxControl
				label={ __( 'Must be a rectangle', 'ohmylms' ) }
				checked={ !! constraints.rectangle }
				onChange={ ( rectangle ) =>
					set( {
						rectangle,
					} )
				}
			/>
			<CheckboxControl
				label={ __( 'Squares must be connected', 'ohmylms' ) }
				checked={ !! constraints.connected }
				onChange={ ( connected ) =>
					set( {
						connected,
					} )
				}
			/>
			<CheckboxControl
				label={ __(
					'Show the learner their current area and perimeter',
					'ohmylms'
				) }
				checked={ !! value.show_measures }
				onChange={ ( _showMeasures ) =>
					onChange( {
						show_measures: _showMeasures,
					} )
				}
			/>
		</div>
	);
}

/**
 * The scale and the two ends of the solution of an inequality.
 * @param {Object}  root0
 * @param {Data}    root0.value
 * @param {OnPatch} root0.onChange
 */
export function InequalityLineEditor( { value, onChange } ) {
	const scale = [
		{ key: 'min', label: __( 'Minimum', 'ohmylms' ) },
		{ key: 'max', label: __( 'Maximum', 'ohmylms' ) },
		{ key: 'step', label: __( 'Tick step', 'ohmylms' ) },
		{ key: 'snap', label: __( 'Snap to', 'ohmylms' ) },
	];
	const ends = [
		{ key: 'low', label: __( 'Left end', 'ohmylms' ), start: value.min },
		{ key: 'high', label: __( 'Right end', 'ohmylms' ), start: value.max },
	];
	const isOn = ( /** @type {string} */ end ) =>
		! [ '', null, undefined ].includes( value[ end ] );
	const modeOf = ( /** @type {string} */ end ) => {
		if ( ! isOn( end ) ) {
			return 'none';
		}
		return value[ end + '_closed' ] ? 'closed' : 'open';
	};
	return (
		<div className="ohmylms-interactive-editor">
			<div className="ohmylms-interactive-row">
				{ scale.map( ( { key, label } ) => (
					<TextControl
						key={ key }
						label={ label }
						help={
							key === 'snap'
								? __( 'Empty means the tick step.', 'ohmylms' )
								: undefined
						}
						{ ...numberOrFormula( value[ key ], ( next ) =>
							onChange( { [ key ]: next } )
						) }
					/>
				) ) }
			</div>
			{ ends.map( ( { key, label, start } ) => (
				<div key={ key } className="ohmylms-interactive-row">
					<SelectControl
						label={ label }
						value={ modeOf( key ) }
						options={ [
							{
								value: 'open',
								label: __(
									'○ Not included (< or >)',
									'ohmylms'
								),
							},
							{
								value: 'closed',
								label: __( '● Included (≤ or ≥)', 'ohmylms' ),
							},
							{
								value: 'none',
								label: __( 'Goes on forever', 'ohmylms' ),
							},
						] }
						onChange={ ( mode ) =>
							onChange(
								mode === 'none'
									? {
											[ key ]: null,
											[ key + '_closed' ]: false,
										}
									: {
											[ key ]: isOn( key )
												? value[ key ]
												: start,
											[ key + '_closed' ]:
												mode === 'closed',
										}
							)
						}
					/>
					{ isOn( key ) && (
						<TextControl
							label={ __( 'At', 'ohmylms' ) }
							{ ...numberOrFormula( value[ key ], ( next ) =>
								onChange( { [ key ]: next } )
							) }
						/>
					) }
				</div>
			) ) }
		</div>
	);
}

/**
 * The shape, the grid and the move that gives the correct image.
 * @param {Object}  root0
 * @param {Data}    root0.value
 * @param {OnPatch} root0.onChange
 */
export function MoveShapeEditor( { value, onChange } ) {
	const [ typed, setTyped ] = useState( () => formatPoints( value.points ) );
	// Keep what is being typed until it means something else than the saved corners.
	const corners =
		formatPoints( parsePoints( typed ) ) === formatPoints( value.points )
			? typed
			: formatPoints( value.points );
	const number = (
		/** @type {string} */ key,
		/** @type {string} */ label
	) => (
		<TextControl
			key={ key }
			label={ label }
			{ ...numberOrFormula( value[ key ], ( next ) =>
				onChange( { [ key ]: next } )
			) }
		/>
	);
	return (
		<div className="ohmylms-interactive-editor">
			<TextControl
				label={ __( 'Corners of the shape, in order', 'ohmylms' ) }
				help={ __( 'For example (1, 1), (4, 1), (1, 3).', 'ohmylms' ) }
				value={ corners }
				onChange={ ( text ) => {
					setTyped( text );
					onChange( { points: parsePoints( text ) } );
				} }
			/>
			<div className="ohmylms-interactive-row">
				{ number( 'min', __( 'Grid from', 'ohmylms' ) ) }
				{ number( 'max', __( 'Grid to', 'ohmylms' ) ) }
				<SelectControl
					label={ __( 'Shape moves in', 'ohmylms' ) }
					value={ value.snap === 0.5 ? '0.5' : '1' }
					options={ [
						{ value: '1', label: __( 'Whole squares', 'ohmylms' ) },
						{
							value: '0.5',
							label: __( 'Half squares', 'ohmylms' ),
						},
					] }
					onChange={ ( snap ) =>
						onChange( { snap: Number( snap ) } )
					}
				/>
			</div>
			<div className="ohmylms-interactive-row">
				<SelectControl
					label={ __( 'Correct move', 'ohmylms' ) }
					value={ value.move || 'translate' }
					options={ [
						{
							value: 'translate',
							label: __( 'Slide (translation)', 'ohmylms' ),
						},
						{
							value: 'reflect',
							label: __( 'Flip (reflection)', 'ohmylms' ),
						},
						{
							value: 'rotate',
							label: __( 'Turn (rotation)', 'ohmylms' ),
						},
					] }
					onChange={ ( move ) =>
						onChange( {
							move,
							line: value.line || 'x',
							line_at: value.line_at ?? 0,
							angle: value.angle || 90,
							cx: value.cx ?? 0,
							cy: value.cy ?? 0,
							dx: value.dx ?? 1,
							dy: value.dy ?? 0,
						} )
					}
				/>
				{ value.move === 'translate' && (
					<Fragment>
						{ number(
							'dx',
							__( 'Right (minus for left)', 'ohmylms' )
						) }
						{ number(
							'dy',
							__( 'Up (minus for down)', 'ohmylms' )
						) }
					</Fragment>
				) }
				{ value.move === 'reflect' && (
					<Fragment>
						<SelectControl
							label={ __( 'Mirror line', 'ohmylms' ) }
							value={ value.line || 'x' }
							options={ [
								{ value: 'x', label: 'x = c' },
								{ value: 'y', label: 'y = c' },
								{ value: 'up', label: 'y = x + c' },
								{ value: 'down', label: 'y = −x + c' },
							] }
							onChange={ ( line ) => onChange( { line } ) }
						/>
						{ number( 'line_at', __( 'Value of c', 'ohmylms' ) ) }
					</Fragment>
				) }
				{ value.move === 'rotate' && (
					<Fragment>
						<SelectControl
							label={ __( 'Turn by', 'ohmylms' ) }
							value={
								/** @type {'90'|'180'|'270'} */ (
									String( value.angle || 90 )
								)
							}
							options={ [
								{
									value: '90',
									label: __( '90° anticlockwise', 'ohmylms' ),
								},
								{ value: '180', label: '180°' },
								{
									value: '270',
									label: __( '90° clockwise', 'ohmylms' ),
								},
							] }
							onChange={ ( angle ) =>
								onChange( { angle: Number( angle ) } )
							}
						/>
						{ number( 'cx', __( 'Centre x', 'ohmylms' ) ) }
						{ number( 'cy', __( 'Centre y', 'ohmylms' ) ) }
					</Fragment>
				) }
			</div>
			{ value.move !== 'translate' && (
				<CheckboxControl
					label={ __(
						'Show the mirror line or the centre to the learner',
						'ohmylms'
					) }
					help={ __( 'Makes the question easier.', 'ohmylms' ) }
					checked={ !! value.show_guide }
					onChange={ ( guide ) => onChange( { show_guide: guide } ) }
				/>
			) }
		</div>
	);
}

/**
 * The learner's widget built from the unsaved settings, using the same script learners get.
 * Falls back to a note when the player scripts are not on the page.
 * @param {Object}  root0
 * @param {string}  root0.type
 * @param {Data}    [root0.settings]
 * @param {OnPatch} [root0.onApply]  Only supplied for direct authoring.
 */
export function VisualPreview( { type, settings = {}, onApply } ) {
	const holder = useRef( /** @type {HTMLDivElement|null} */ ( null ) );
	const signature = JSON.stringify( [ type, settings ] );
	const echo = useRef( '' );
	const current = useRef( { settings, onApply } );
	useEffect( () => {
		current.current = { settings, onApply };
	} );
	const mounted = useRef( { signature: '', id: 0 } );
	const author = Boolean( onApply );
	// Preserve the captured pointer when the writer echoes our own patch.
	// External changes (including undo) must recreate the control from its key.
	const revision =
		mounted.current.id +
		Number(
			signature !== mounted.current.signature &&
				signature !== echo.current
		);
	useEffect( () => {
		mounted.current = { signature, id: revision };
	} );
	useEffect( () => {
		const player = window.OhMyLMSInteractive;
		const node = holder.current;
		if ( ! node || ! player ) {
			return undefined;
		}
		echo.current = '';
		node.textContent = '';
		const config = {
			...settings,
		};
		// A {{formula}} has no value until a learner gets a question, so the preview skips it.
		[ 'min', 'max', 'step', 'snap', 'tolerance', 'target' ].forEach(
			( name ) => {
				if ( typeof config[ name ] === 'string' ) {
					delete config[ name ];
				}
			}
		);
		if ( type === 'build-chart' && settings.show_table ) {
			config.table = ( settings.categories || [] ).map(
				( /** @type {Data} */ category ) => ( {
					label: category.label,
					// A {{variable}} has no value yet, so the preview shows a bar of zero.
					value:
						typeof settings.values?.[ category.id ] === 'number'
							? settings.values[ category.id ]
							: 0,
				} )
			);
		}
		if ( type === 'move-shape' && settings.show_guide ) {
			if ( settings.move === 'reflect' ) {
				config.guide = { line: settings.line, at: settings.line_at };
			} else if ( settings.move === 'rotate' ) {
				config.guide = { cx: settings.cx, cy: settings.cy };
			}
		}
		try {
			player.render( node, type, config );
		} catch {
			node.textContent = '';
		}
		const widget = node.querySelector( '[data-ohmylms-interactive]' );
		if ( ! author || ! widget ) {
			return () => {
				node.textContent = '';
			};
		}
		// Restore before listening. Restoring bars emits synchronous change events.
		const initial = widgetAnswer( settings );
		widget.dispatchEvent(
			new CustomEvent( 'ohmylms:restore-widget', {
				detail: initial,
				cancelable: true,
			} )
		);
		if ( type === 'make-amount' ) {
			for ( const [ key, count ] of Object.entries( initial ) ) {
				if (
					count &&
					! Array.from(
						widget.querySelectorAll( '[data-answer-key]' )
					).some(
						( input ) =>
							input.getAttribute( 'data-answer-key' ) === key
					)
				) {
					const input = node.ownerDocument.createElement( 'input' );
					input.type = 'hidden';
					input.dataset.answerKey = key;
					input.value = String( count );
					widget.appendChild( input );
				}
			}
		}
		let pending = false;
		let disposed = false;
		const change = ( /** @type {Event} */ event ) => {
			if ( event.target !== widget || pending ) {
				return;
			}
			pending = true;
			queueMicrotask( () => {
				pending = false;
				if ( disposed ) {
					return;
				}
				const fields = Object.fromEntries(
					Array.from(
						widget.querySelectorAll( 'input[data-answer-key]' ),
						( input ) => [
							input.getAttribute( 'data-answer-key' ),
							/** @type {HTMLInputElement} */ ( input ).value,
						]
					)
				);
				const latest = current.current.settings;
				let patch = visualAnswer( latest, fields );
				if ( ! Object.keys( fields ).length ) {
					if ( type === 'shade-model' ) {
						patch = { answer: 0 };
					}
					if ( type === 'make-amount' ) {
						patch = { target: 0 };
					}
				}
				if ( ! patch ) {
					return;
				}
				if ( type === 'build-chart' && latest.show_table ) {
					widget
						.querySelectorAll( 'table td' )
						.forEach( ( cell, i ) => {
							const id = latest.categories[ i ]?.id;
							if ( id !== undefined ) {
								cell.textContent =
									String( patch?.values[ id ] ) +
									( latest.unit ? ' ' + latest.unit : '' );
							}
						} );
				}
				const next = JSON.stringify( [
					type,
					{ ...latest, ...patch },
				] );
				if (
					next === JSON.stringify( [ type, latest ] ) ||
					next === echo.current
				) {
					return;
				}
				echo.current = next;
				current.current.onApply?.( patch );
			} );
		};
		widget.addEventListener( 'change', change );
		return () => {
			disposed = true;
			widget.removeEventListener( 'change', change );
			node.textContent = '';
		};
	}, [ revision, author ] ); // eslint-disable-line react-hooks/exhaustive-deps
	return (
		<Fragment>
			<div ref={ holder } className="ohmylms-visual-preview" />
			{ ! window.OhMyLMSInteractive && (
				<p>
					{ __(
						'The interactive preview is not available on this screen.',
						'ohmylms'
					) }
				</p>
			) }
		</Fragment>
	);
}
