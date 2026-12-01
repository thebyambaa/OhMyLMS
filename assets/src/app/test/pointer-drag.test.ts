import {
	DRAGGING_CLASS,
	READY_CLASS,
	bridgeTouchDrag,
	createTransfer,
	movedFarEnough,
	startsFingerDrag,
} from '../../../interactivity/pointer-drag.mjs';

// A pointer event of one type; jsdom has no PointerEvent, so mouse events carry the pointer fields.
function pointer(
	type: string,
	target: Element,
	x: number,
	y: number,
	pointerType = 'touch'
) {
	const event = new MouseEvent( type, {
		bubbles: true,
		cancelable: true,
		clientX: x,
		clientY: y,
	} );
	Object.defineProperties( event, {
		pointerId: { value: 1 },
		pointerType: { value: pointerType },
		isPrimary: { value: true },
	} );
	target.dispatchEvent( event );
	return event;
}

describe( 'drag helpers', () => {
	it( 'starts only for the primary touch or pen contact', () => {
		expect( startsFingerDrag( { pointerType: 'touch', button: 0 } ) ).toBe(
			true
		);
		expect( startsFingerDrag( { pointerType: 'pen', button: 0 } ) ).toBe(
			true
		);
		expect( startsFingerDrag( { pointerType: 'mouse', button: 0 } ) ).toBe(
			false
		);
		expect(
			startsFingerDrag( {
				pointerType: 'touch',
				button: 0,
				isPrimary: false,
			} )
		).toBe( false );
		expect( startsFingerDrag( { pointerType: 'touch', button: 2 } ) ).toBe(
			false
		);
	} );

	it( 'keeps a small wobble a tap', () => {
		expect( movedFarEnough( { x: 0, y: 0 }, { x: 3, y: 4 } ) ).toBe(
			false
		);
		expect( movedFarEnough( { x: 0, y: 0 }, { x: 6, y: 8 } ) ).toBe( true );
		expect( movedFarEnough( { x: 0, y: 0 }, { x: 3, y: 4 }, 5 ) ).toBe(
			true
		);
	} );

	it( 'carries data from the start of a drag to the drop', () => {
		const transfer = createTransfer();
		expect( transfer.getData( 'text/plain' ) ).toBe( '' );
		transfer.setData( 'text/plain', 'i3' );
		expect( transfer.getData( 'text/plain' ) ).toBe( 'i3' );
		expect( transfer.types ).toEqual( [ 'text/plain' ] );
	} );
} );

describe( 'bridgeTouchDrag', () => {
	let root: HTMLElement;
	let item: HTMLElement;
	let zone: HTMLElement;
	let other: HTMLElement;
	let log: string[];
	let detach: () => void;
	let under: Element | null;

	beforeEach( () => {
		document.body.innerHTML = `
			<div id="root">
				<ul>
					<li class="item" id="apple"><span class="grip">::</span> Apple</li>
					<li class="item" id="pear"><span class="grip">::</span> Pear</li>
				</ul>
				<div class="zone" id="fruit">Fruit</div>
				<div class="zone" id="animals">Animals</div>
			</div>`;
		root = document.getElementById( 'root' ) as HTMLElement;
		item = document.getElementById( 'apple' ) as HTMLElement;
		zone = document.getElementById( 'fruit' ) as HTMLElement;
		other = document.getElementById( 'animals' ) as HTMLElement;
		log = [];
		under = zone;
		document.elementFromPoint = vi.fn( () => under );
		item.addEventListener( 'dragstart', ( event ) => {
			( event as unknown as DragEvent ).dataTransfer?.setData(
				'text/plain',
				item.id
			);
			log.push( 'dragstart' );
		} );
		item.addEventListener( 'dragend', () => log.push( 'dragend' ) );
		for ( const target of [ zone, other ] ) {
			target.addEventListener( 'dragover', () =>
				log.push( `over:${ target.id }` )
			);
			target.addEventListener( 'dragleave', () =>
				log.push( `leave:${ target.id }` )
			);
			target.addEventListener( 'drop', ( event ) => {
				const drop = event as unknown as DragEvent;
				log.push(
					`drop:${ target.id }:${ drop.dataTransfer?.getData(
						'text/plain'
					) }:${ drop.clientX },${ drop.clientY }`
				);
			} );
		}
		detach = bridgeTouchDrag( root, {
			itemSelector: '.item',
			targetSelector: '.zone',
		} );
	} );

	afterEach( () => detach() );

	it( 'turns a touch drag into the browser drag events, ghost included', () => {
		pointer( 'pointerdown', item, 10, 10 );
		pointer( 'pointermove', item, 12, 12 );
		expect( log ).toEqual( [] );
		pointer( 'pointermove', item, 60, 120 );
		expect( log ).toEqual( [ 'dragstart', 'over:fruit' ] );
		expect( item ).toHaveClass( DRAGGING_CLASS );
		expect( zone ).toHaveClass( READY_CLASS );
		const ghost = document.querySelector(
			'.oml-drag-ghost'
		) as HTMLElement;
		expect( ghost ).not.toBeNull();
		expect( ghost ).toHaveAttribute( 'aria-hidden', 'true' );
		expect( ghost.style.pointerEvents ).toBe( 'none' );
		pointer( 'pointerup', item, 60, 120 );
		expect( log ).toEqual( [
			'dragstart',
			'over:fruit',
			'drop:fruit:apple:60,120',
			'dragend',
		] );
		expect( item ).not.toHaveClass( DRAGGING_CLASS );
		expect( zone ).not.toHaveClass( READY_CLASS );
		expect( document.querySelector( '.oml-drag-ghost' ) ).toBeNull();
	} );

	it( 'moves the highlight from one target to the next', () => {
		pointer( 'pointerdown', item, 10, 10 );
		pointer( 'pointermove', item, 40, 40 );
		under = other;
		pointer( 'pointermove', item, 80, 80 );
		expect( zone ).not.toHaveClass( READY_CLASS );
		expect( other ).toHaveClass( READY_CLASS );
		expect( log ).toContain( 'leave:fruit' );
		pointer( 'pointerup', item, 80, 80 );
		expect( log ).toContain( 'drop:animals:apple:80,80' );
	} );

	it( 'does not drop outside any target', () => {
		under = null;
		pointer( 'pointerdown', item, 10, 10 );
		pointer( 'pointermove', item, 60, 60 );
		pointer( 'pointerup', item, 60, 60 );
		expect( log ).toEqual( [ 'dragstart', 'dragend' ] );
	} );

	it( 'switches off the pieces own browser drag while a finger is down, then restores it', () => {
		item.setAttribute( 'draggable', 'true' );
		pointer( 'pointerdown', item, 10, 10 );
		expect( item.draggable ).toBe( false );
		pointer( 'pointermove', item, 60, 60 );
		pointer( 'pointerup', item, 60, 60 );
		expect( item.draggable ).toBe( true );
		// A tap restores it too.
		pointer( 'pointerdown', item, 10, 10 );
		pointer( 'pointerup', item, 10, 10 );
		expect( item.draggable ).toBe( true );
		// And so does detaching in the middle of a press.
		pointer( 'pointerdown', item, 10, 10 );
		detach();
		expect( item.draggable ).toBe( true );
	} );

	it( 'leaves a tap alone and lets its click through', () => {
		const clicked = vi.fn();
		item.addEventListener( 'click', clicked );
		pointer( 'pointerdown', item, 10, 10 );
		pointer( 'pointerup', item, 10, 10 );
		item.click();
		expect( log ).toEqual( [] );
		expect( clicked ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'swallows the click that follows a drag so the piece is not also pressed', () => {
		const clicked = vi.fn();
		item.addEventListener( 'click', clicked );
		pointer( 'pointerdown', item, 10, 10 );
		pointer( 'pointermove', item, 60, 60 );
		pointer( 'pointerup', item, 60, 60 );
		item.click();
		expect( clicked ).not.toHaveBeenCalled();
	} );

	it( 'ignores the mouse, which the browser drags itself', () => {
		pointer( 'pointerdown', item, 10, 10, 'mouse' );
		pointer( 'pointermove', item, 60, 60, 'mouse' );
		expect( log ).toEqual( [] );
		expect( document.querySelector( '.oml-drag-ghost' ) ).toBeNull();
	} );

	it( 'ends the drag without a drop when the browser cancels it', () => {
		pointer( 'pointerdown', item, 10, 10 );
		pointer( 'pointermove', item, 60, 60 );
		pointer( 'pointercancel', item, 60, 60 );
		expect( log ).toEqual( [ 'dragstart', 'over:fruit', 'dragend' ] );
		expect( document.querySelector( '.oml-drag-ghost' ) ).toBeNull();
		expect( zone ).not.toHaveClass( READY_CLASS );
	} );

	it( 'can be limited to a handle so the rest of the piece still scrolls', () => {
		detach();
		detach = bridgeTouchDrag( root, {
			itemSelector: '.item',
			targetSelector: '.zone',
			handleSelector: '.grip',
		} );
		pointer( 'pointerdown', item, 10, 10 );
		pointer( 'pointermove', item, 60, 60 );
		expect( log ).toEqual( [] );
		const grip = item.querySelector( '.grip' ) as HTMLElement;
		pointer( 'pointerdown', grip, 10, 10 );
		pointer( 'pointermove', grip, 60, 60 );
		expect( log[ 0 ] ).toBe( 'dragstart' );
		pointer( 'pointerup', grip, 60, 60 );
	} );

	it( 'stops listening once detached', () => {
		detach();
		pointer( 'pointerdown', item, 10, 10 );
		pointer( 'pointermove', item, 60, 60 );
		expect( log ).toEqual( [] );
	} );
} );
