import { createElement, useState } from '@wordpress/element';
import {
	Button,
	CheckboxControl,
	SelectControl,
	TextControl,
	TextareaControl,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';

/** @typedef {import('./editorTypes').Data} Data */
/** @typedef {{prompt:string, options:string[], answer:number, explanation:string}} Level */

const blank = () => ( {
	prompt: '',
	options: [ '', '' ],
	answer: 0,
	explanation: '',
} );

/**
 * Edit one practice round at a time, keeping the single-round fallback in sync.
 * @param {{value:Data, onChange:import('./editorTypes').OnPatch}} props Editor settings.
 */
export function GameLevelsEditor( { value, onChange } ) {
	const [ index, select ] = useState( 0 );
	/** @type {Level[]} */
	const levels = value.practice_levels || [];
	const active = Math.min( index, levels.length - 1 );
	const current = levels[ active ];
	const save = ( /** @type {Level[]} */ list ) => {
		const first = list[ 0 ];
		onChange( {
			practice_levels: list,
			choices: first.options.map( ( text, i ) => ( {
				id: 'c' + ( i + 1 ),
				text,
			} ) ),
			correct: 'c' + ( first.answer + 1 ),
			seconds: value.seconds || 20,
			score: { enabled: true, value: 0 },
		} );
	};
	const edit = ( /** @type {Partial<Level>} */ patch ) =>
		save(
			levels.map( ( row, i ) =>
				i === active ? { ...row, ...patch } : row
			)
		);
	const choices = /** @type {Data[]} */ ( value.choices || [] );
	return (
		<>
			<CheckboxControl
				label={ __( 'Practice levels', 'ohmylms' ) }
				help={ __(
					'Untimed and ungraded. Students see the correct answer and explanation after each choice. Switching back keeps only the first level’s answers.',
					'ohmylms'
				) }
				checked={ !! current }
				onChange={ ( enabled ) => {
					select( 0 );
					if ( ! enabled ) {
						onChange( {
							practice_levels: [],
							score: { enabled: true, value: 1 },
						} );
						return;
					}
					const answer = choices.findIndex(
						( c ) => c.id === value.correct
					);
					save( [
						{
							...blank(),
							options:
								choices.length >= 2
									? choices
											.slice( 0, 4 )
											.map( ( c ) => c.text )
									: [ '', '' ],
							answer: answer >= 0 && answer < 4 ? answer : 0,
						},
					] );
				} }
				disabled={ ! current && choices.length > 4 }
			/>
			{ ! current && choices.length > 4 && (
				<p>
					{ __(
						'Reduce the choices to four before enabling practice levels.',
						'ohmylms'
					) }
				</p>
			) }
			{ current && (
				<fieldset style={ { display: 'grid', gap: 12, minWidth: 0 } }>
					<SelectControl
						label={ __( 'Edit level', 'ohmylms' ) }
						value={ String( active ) }
						options={ levels.map( ( row, i ) => ( {
							value: String( i ),
							label:
								i +
								1 +
								' · ' +
								( row.prompt || __( 'New level', 'ohmylms' ) ),
						} ) ) }
						onChange={ ( v ) => select( Number( v ) ) }
					/>
					<TextControl
						label={ __( 'Level question', 'ohmylms' ) }
						maxLength={ 500 }
						value={ current.prompt }
						onChange={ ( prompt ) => edit( { prompt } ) }
					/>
					{ current.options.map( ( text, i ) => (
						<TextControl
							key={ i }
							label={
								__( 'Answer', 'ohmylms' ) + ' ' + ( i + 1 )
							}
							maxLength={ 80 }
							value={ text }
							onChange={ ( v ) =>
								edit( {
									options: current.options.map( ( old, j ) =>
										j === i ? v : old
									),
								} )
							}
						/>
					) ) }
					<div>
						<Button
							variant="secondary"
							disabled={ current.options.length >= 4 }
							onClick={ () =>
								edit( { options: [ ...current.options, '' ] } )
							}
						>
							{ __( 'Add answer', 'ohmylms' ) }
						</Button>
						<Button
							variant="tertiary"
							disabled={
								current.options.length <= 2 ||
								current.answer === current.options.length - 1
							}
							onClick={ () =>
								edit( {
									options: current.options.slice( 0, -1 ),
								} )
							}
						>
							{ __( 'Remove last answer', 'ohmylms' ) }
						</Button>
					</div>
					<SelectControl
						label={ __( 'Correct answer', 'ohmylms' ) }
						value={ String( current.answer ) }
						options={ current.options.map( ( text, i ) => ( {
							value: String( i ),
							label: i + 1 + ' · ' + text,
						} ) ) }
						onChange={ ( v ) => edit( { answer: Number( v ) } ) }
					/>
					<TextareaControl
						label={ __( 'Explanation after answering', 'ohmylms' ) }
						maxLength={ 1000 }
						value={ current.explanation }
						onChange={ ( explanation ) => edit( { explanation } ) }
					/>
					{ ( ! current.prompt.trim() ||
						current.options.some( ( v ) => ! v.trim() ) ||
						new Set( current.options.map( ( v ) => v.trim() ) )
							.size !== current.options.length ) && (
						<p role="status">
							{ __(
								'Enter a question and distinct answers for this level.',
								'ohmylms'
							) }
						</p>
					) }
					<div>
						<Button
							variant="primary"
							disabled={ levels.length >= 10 }
							onClick={ () => {
								save( [ ...levels, blank() ] );
								select( levels.length );
							} }
						>
							{ __( 'Add level', 'ohmylms' ) }
						</Button>
						<Button
							variant="tertiary"
							isDestructive
							disabled={ levels.length <= 1 }
							onClick={ () => {
								save(
									levels.filter( ( row, i ) => i !== active )
								);
								select( Math.max( 0, active - 1 ) );
							} }
						>
							{ __( 'Remove level', 'ohmylms' ) }
						</Button>
					</div>
				</fieldset>
			) }
		</>
	);
}
