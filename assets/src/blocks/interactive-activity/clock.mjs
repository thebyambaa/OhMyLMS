import { clockAngles, clockText } from './activities.mjs';
import {
	createActivity,
	createTasks,
	fill,
	followPointer,
	html,
	icon,
	stepper,
	svg,
} from './kit.mjs';

const SIZE = 260;
const CENTRE = SIZE / 2;
const RIM = CENTRE - 6;

/**
 * Analogue clock the learner sets by dragging either hand or with the sliders.
 *
 * @param {Element} container Empty host element.
 * @param {Object}  raw       Stored configuration.
 * @param {Object}  options   Mount options.
 * @return {{update: function(Object): void, destroy: function(): void}} Handle.
 */
export function mountClock( container, raw, options = {} ) {
	return createActivity( 'clock', container, raw, options, ( root, ctx ) => {
		const { doc, labels } = ctx;
		let hour = 3;
		let minute = 0;
		const at = ( angle, radius ) => [
			CENTRE + Math.sin( angle ) * radius,
			CENTRE - Math.cos( angle ) * radius,
		];
		const face = svg( doc, 'svg', {
			viewBox: `0 0 ${ SIZE } ${ SIZE }`,
			class: 'ohmylms-activity-svg is-clock',
			role: 'img',
		} );
		face.append(
			svg( doc, 'circle', {
				cx: CENTRE,
				cy: CENTRE,
				r: RIM,
				class: 'ohmylms-activity-clock-face',
			} )
		);
		for ( let i = 1; i <= 60; i++ ) {
			const angle = ( i * Math.PI ) / 30;
			const five = i % 5 === 0;
			const [ x1, y1 ] = at( angle, RIM - 24 );
			const [ x2, y2 ] = at( angle, RIM - ( five ? 33 : 28 ) );
			face.append(
				svg( doc, 'line', {
					x1,
					y1,
					x2,
					y2,
					class: `ohmylms-tool-minute-tick${ five ? ' is-five' : '' }`,
				} )
			);
			if ( five ) {
				const [ mx, my ] = at( angle, RIM - 13 );
				const [ hx, hy ] = at( angle, RIM - 47 );
				face.append(
					svg(
						doc,
						'text',
						{
							x: mx,
							y: my + 3.5,
							'text-anchor': 'middle',
							class: 'ohmylms-tool-minute-label',
						},
						String( i % 60 ).padStart( 2, '0' )
					),
					svg(
						doc,
						'text',
						{
							x: hx,
							y: hy + 7,
							'text-anchor': 'middle',
							class: 'ohmylms-tool-hour-label',
						},
						String( i / 5 )
					)
				);
			}
		}
		const hand = ( kind, length ) => {
			const group = svg( doc, 'g', {
				class: `ohmylms-activity-hand is-${ kind }`,
			} );
			group.append(
				svg( doc, 'line', {
					x1: CENTRE,
					y1: CENTRE + 12,
					x2: CENTRE,
					y2: CENTRE - length,
				} ),
				svg( doc, 'circle', {
					cx: CENTRE,
					cy: CENTRE - length,
					r: kind === 'hour' ? 8 : 7,
				} )
			);
			return group;
		};
		const hourHand = hand( 'hour', 48 );
		const minuteHand = hand( 'minute', 80 );
		face.append(
			hourHand,
			minuteHand,
			svg( doc, 'circle', {
				cx: CENTRE,
				cy: CENTRE,
				r: 6,
				class: 'ohmylms-tool-hub',
			} )
		);
		const digital = html( doc, 'p', 'ohmylms-activity-digital', {
			'aria-live': 'polite',
		} );
		const change = () => {
			tasks.touch();
			ctx.changed();
		};
		const hours = stepper(
			ctx,
			labels.hours,
			{ min: 0, max: 23, step: 1 },
			( value ) => {
				hour = value;
				change();
			}
		);
		const minutes = stepper(
			ctx,
			labels.minutes,
			{ min: 0, max: 59, step: 1 },
			( value ) => {
				minute = snapMinute( value );
				change();
			}
		);
		hours.field.classList.add( 'is-hour' );
		minutes.field.classList.add( 'is-minute' );
		const tasks = createTasks(
			ctx,
			( task ) =>
				fill( labels.taskClock, {
					time: `${ task.hour }:${ String( task.minute ).padStart( 2, '0' ) }`,
				} ),
			( task ) => hour % 12 === task.hour % 12 && minute === task.minute
		);
		const controls = html( doc, 'div', 'ohmylms-activity-controls' );
		controls.append( hours.field, minutes.field );
		root.append( tasks.node, face, digital, controls );

		const snapMinute = ( value ) => {
			const snap = ctx.config.snap;
			return ( Math.round( value / snap ) * snap ) % 60;
		};
		const pointer = ( event ) => {
			const box = face.getBoundingClientRect();
			const dx = event.clientX - ( box.left + box.width / 2 );
			const dy = event.clientY - ( box.top + box.height / 2 );
			return {
				degrees:
					( ( Math.atan2( dx, -dy ) * 180 ) / Math.PI + 360 ) % 360,
				// Distance from the centre in drawing units.
				reach: ( Math.hypot( dx, dy ) / box.width ) * SIZE,
			};
		};
		const apart = ( a, b ) => {
			const gap = Math.abs( a - b ) % 360;
			return Math.min( gap, 360 - gap );
		};
		face.addEventListener( 'pointerdown', ( event ) => {
			if ( event.button ) {
				return;
			}
			event.preventDefault();
			const start = pointer( event );
			const angles = clockAngles( hour, minute );
			// Near the short hand, and closer to it than to the long one, the press takes the short hand.
			const onHour =
				start.reach < 64 &&
				apart( start.degrees, angles.hour ) <
					apart( start.degrees, angles.minute );
			const move = ( moved ) => {
				const { degrees } = pointer( moved );
				if ( onHour ) {
					const turn =
						( ( Math.round( ( degrees - minute * 0.5 ) / 30 ) %
							12 ) +
							12 ) %
						12;
					const before = hour % 12;
					// Passing 12 goes on to the next half of the day.
					let half = hour < 12 ? 0 : 12;
					if (
						( before >= 9 && turn <= 2 ) ||
						( before <= 2 && turn >= 9 )
					) {
						half = 12 - half;
					}
					if ( turn + half === hour ) {
						return;
					}
					hour = turn + half;
				} else {
					const next = snapMinute( degrees / 6 );
					if ( next === minute ) {
						return;
					}
					// Passing 12 carries the hour with it.
					if ( minute >= 45 && next < 15 ) {
						hour = ( hour + 1 ) % 24;
					} else if ( minute < 15 && next >= 45 ) {
						hour = ( hour + 23 ) % 24;
					}
					minute = next;
				}
				change();
			};
			face.classList.add( 'is-dragging' );
			move( event );
			followPointer( event, move, () =>
				face.classList.remove( 'is-dragging' )
			);
		} );

		const render = () => {
			const angles = clockAngles( hour, minute );
			hourHand.setAttribute(
				'transform',
				`rotate(${ angles.hour } ${ CENTRE } ${ CENTRE })`
			);
			minuteHand.setAttribute(
				'transform',
				`rotate(${ angles.minute } ${ CENTRE } ${ CENTRE })`
			);
			const hidden = tasks.active() && ! tasks.solved();
			const time = clockText( hour, minute, ctx.config.format24 );
			face.setAttribute(
				'aria-label',
				hidden ? labels.clock : `${ labels.clock }: ${ time }`
			);
			const day = hour >= 6 && hour < 18;
			digital.replaceChildren(
				icon( doc, day ? 'sun' : 'moon' ),
				html( doc, 'span', '', null, time )
			);
			digital.classList.toggle( 'is-day', day );
			digital.hidden = hidden || ! ctx.config.showDigital;
			minutes.input.step = ctx.config.snap;
			hours.set( hour );
			minutes.set( minute );
			// In a task the numbers beside the sliders would give the time away.
			hours.output.hidden = hidden;
			minutes.output.hidden = hidden;
		};

		return {
			reset() {
				hour = ctx.config.hour;
				minute = ctx.config.minute;
				tasks.reset( { hour: hour % 12 || 12, minute } );
			},
			render,
			// The answer shape of the set-clock question type: hour 1 to 12 and minute.
			answer: () => ( {
				question: 'set-clock',
				values: { h: hour % 12 || 12, m: minute },
				text: clockText( hour, minute, ctx.config.format24 ),
			} ),
		};
	} );
}
