import { createElement, useRef, useState } from '@wordpress/element';
import {
	Button,
	Notice,
	TextareaControl,
	ToggleControl,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { hotTextParts, hotTextNormalize } from './hotTextModel.mjs';

/**
 * Passage-based hot text editor: select words, phrases, sentences or
 * paragraphs in the passage and make them options.
 * @param {Object}                                       props
 * @param {import('./hotTextModel.mjs').HotTextSettings} props.value    Settings.
 * @param {import('./editorTypes').OnPatch}              props.onChange Patch callback.
 */
export function HotTextEditor( { value, onChange } ) {
	/** @type {import('react').MutableRefObject<HTMLDivElement|null>} */
	const wrap = useRef( null );
	const settings = hotTextNormalize( value );

	const [ message, setMessage ] = useState( '' );
	const parts = hotTextParts( settings );
	let text = '';
	/** @type {Array<{id:string,start:number,end:number}>} */
	const ranges = [];
	for ( const part of parts ) {
		if ( part.token ) {
			ranges.push( {
				id: part.token.id,
				start: text.length,
				end: text.length + part.token.text.length,
			} );
			text += part.token.text;
		} else {
			text += part.text || '';
		}
	}
	/**
	 * @param {string}        next  New passage.
	 * @param {typeof ranges} marks Option positions.
	 */
	function save( next, marks ) {
		let passage = '',
			last = 0;
		const tokens = marks.map( ( { id, start, end } ) => {
			passage += next.slice( last, start ) + '[[' + id + ']]';
			last = end;
			return { id, text: next.slice( start, end ) };
		} );
		onChange( {
			...settings,
			passage: passage + next.slice( last ),
			tokens,
			correct: settings.correct.filter( ( id ) =>
				tokens.some( ( t ) => t.id === id )
			),
		} );
	}
	const edit = ( /** @type {string} */ next ) => {
		let start = 0,
			end = text.length;
		while (
			start < Math.min( text.length, next.length ) &&
			text[ start ] === next[ start ]
		) {
			start++;
		}
		const delta = next.length - text.length;
		while (
			end > start &&
			end + delta > start &&
			text[ end - 1 ] === next[ end + delta - 1 ]
		) {
			end--;
		}
		const kept = ranges.filter( ( r ) => r.end <= start || r.start >= end );
		setMessage(
			kept.length === ranges.length
				? ''
				: __(
						'Edited highlights were cleared. Select the new wording to mark it again.',
						'ohmylms'
					)
		);
		save(
			next,
			kept.map( ( r ) =>
				r.start >= end
					? { ...r, start: r.start + delta, end: r.end + delta }
					: r
			)
		);
	};
	const addSelection = () => {
		const area = wrap.current?.querySelector( 'textarea' );
		if ( ! area ) {
			return;
		}
		let { selectionStart: start, selectionEnd: end } = area;
		while ( start < end && /\s/.test( text[ start ] ) ) {
			start++;
		}
		while ( end > start && /\s/.test( text[ end - 1 ] ) ) {
			end--;
		}
		if (
			start === end ||
			ranges.some( ( r ) => r.start < end && r.end > start )
		) {
			setMessage(
				__(
					'Select unmarked text in the passage first. Options cannot overlap.',
					'ohmylms'
				)
			);
			return;
		}
		let i = 1;
		while ( ranges.some( ( r ) => r.id === 't' + i ) ) {
			i++;
		}
		save(
			text,
			[ ...ranges, { id: 't' + i, start, end } ].sort(
				( a, b ) => a.start - b.start
			)
		);
		setMessage(
			__(
				'Option added. Click it below if it is a correct answer.',
				'ohmylms'
			)
		);
	};
	return (
		<div className="oml-hot-text-editor">
			<div ref={ wrap }>
				<TextareaControl
					label={ __( 'Passage', 'ohmylms' ) }
					help={ __(
						'Select a word, phrase or sentence in the passage, then add it as an option. Include distractors too.',
						'ohmylms'
					) }
					rows={ 5 }
					value={ text }
					onChange={ edit }
				/>
			</div>
			<Button variant="secondary" onClick={ addSelection }>
				{ __( '+ Add as option', 'ohmylms' ) }
			</Button>
			<div role="status">{ message }</div>
			<h4>{ __( 'Answer key', 'ohmylms' ) }</h4>
			<p>
				{ __(
					'Click an underlined option to mark it correct. Click again to undo.',
					'ohmylms'
				) }
			</p>
			<div
				className="oml-hot-key"
				style={ {
					whiteSpace: 'pre-wrap',
					lineHeight: 2.2,
					padding: 16,
					border: '1px solid currentColor',
					borderRadius: 8,
					overflowWrap: 'anywhere',
				} }
			>
				{ parts.map( ( { token, text: plain } ) => {
					if ( ! token ) {
						return plain;
					}
					const active = settings.correct.includes( token.id );
					return (
						<button
							key={ token.id }
							type="button"
							aria-pressed={ active }
							style={ {
								font: 'inherit',
								cursor: 'pointer',
								background: active ? '#b9f4d6' : 'transparent',
								color: active ? '#114531' : 'inherit',
								border: 0,
								padding: '0 3px',
								textDecoration: 'underline',
								textUnderlineOffset: '4px',
								whiteSpace: 'normal',
							} }
							onClick={ () =>
								onChange( {
									...settings,
									correct: active
										? settings.correct.filter(
												( id ) => id !== token.id
											)
										: [ ...settings.correct, token.id ],
								} )
							}
						>
							{ active ? '✓ ' : '' }
							{ token.text }
						</button>
					);
				} ) }
			</div>
			<details>
				<summary>{ __( 'Remove options', 'ohmylms' ) }</summary>
				{ settings.tokens.map( ( token ) => (
					<Button
						key={ token.id }
						variant="secondary"
						onClick={ () =>
							save(
								text,
								ranges.filter( ( r ) => r.id !== token.id )
							)
						}
					>
						{ sprintf(
							/* translators: %s: selected passage text. */
							__( 'Remove “%s”', 'ohmylms' ),
							token.text
						) }
					</Button>
				) ) }
			</details>
			{ ranges.length < 2 && (
				<Notice status="warning" isDismissible={ false }>
					{ __( 'Add at least 2 options.', 'ohmylms' ) }
				</Notice>
			) }
			<ToggleControl
				label={ __( 'All-or-nothing scoring', 'ohmylms' ) }
				help={
					settings.scoring === 'all'
						? __(
								'Full marks only for exactly the correct options.',
								'ohmylms'
							)
						: __(
								'Partial credit: (correct picks − wrong picks) ÷ correct options, never below 0.',
								'ohmylms'
							)
				}
				checked={ settings.scoring === 'all' }
				onChange={ ( on ) =>
					onChange( { ...settings, scoring: on ? 'all' : 'partial' } )
				}
			/>
		</div>
	);
}
