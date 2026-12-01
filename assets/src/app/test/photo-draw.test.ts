import {
	MAX_POINTS,
	addPoint,
	mountPhotoDraw,
	pointIn,
	toPath,
	undoStroke,
} from '../../../interactivity/photo-draw.mjs';

const box = { left: 100, top: 50, width: 200, height: 100 };

describe( 'photo drawing helpers', () => {
	it( 'turns a pointer position into a 0 to 100 point, kept inside the photo', () => {
		expect( pointIn( box, 200, 100 ) ).toEqual( { x: 50, y: 50 } );
		expect( pointIn( box, 100, 50 ) ).toEqual( { x: 0, y: 0 } );
		expect( pointIn( box, 5000, -40 ) ).toEqual( { x: 100, y: 0 } );
		expect( pointIn( { ...box, width: 0 }, 150, 80 ) ).toBeNull();
		expect( pointIn( box, 133, 61 )?.x ).toBe( 16.5 );
	} );

	it( 'starts a stroke on the first point and on request, and stops at the limit', () => {
		let points = addPoint( [], { x: 1, y: 2 }, false );
		expect( points ).toEqual( [ { x: 1, y: 2, start: true } ] );
		points = addPoint( points, { x: 3, y: 4 }, false );
		points = addPoint( points, { x: 5, y: 6 }, true );
		expect( points.map( ( point ) => point.start ) ).toEqual( [
			true,
			false,
			true,
		] );
		const full = Array.from( { length: MAX_POINTS }, () => ( {
			x: 0,
			y: 0,
			start: false,
		} ) );
		expect( addPoint( full, { x: 1, y: 1 }, true ) ).toBe( full );
	} );

	it( 'takes back one stroke at a time', () => {
		const points = [
			{ x: 1, y: 1, start: true },
			{ x: 2, y: 2, start: false },
			{ x: 3, y: 3, start: true },
			{ x: 4, y: 4, start: false },
		];
		expect( undoStroke( points ) ).toEqual( points.slice( 0, 2 ) );
		expect( undoStroke( undoStroke( points ) ) ).toEqual( [] );
		expect( undoStroke( [] ) ).toEqual( [] );
	} );

	it( 'builds path data from numbers only', () => {
		expect(
			toPath( [
				{ x: 1, y: 2, start: true },
				{ x: 3.5, y: 4, start: false },
				{ x: 9, y: 9, start: true },
			] )
		).toBe( 'M1 2 L3.5 4 M9 9' );
		expect( toPath( [] ) ).toBe( '' );
	} );
} );

describe( 'mountPhotoDraw', () => {
	function mount() {
		document.body.innerHTML =
			'<svg id="layer"><path id="path"></path></svg>';
		const layer = document.getElementById(
			'layer'
		) as unknown as SVGSVGElement;
		const path = document.getElementById(
			'path'
		) as unknown as SVGPathElement;
		layer.getBoundingClientRect = () =>
			( { ...box, right: 300, bottom: 150, x: 100, y: 50 } ) as DOMRect;
		const changes: unknown[] = [];
		const pen = mountPhotoDraw( layer, path, {
			points: [],
			onChange: ( points ) => changes.push( points ),
		} );
		return { layer, path, pen, changes };
	}

	function pointer( layer: Element, type: string, x: number, y: number ) {
		const event = new MouseEvent( type, {
			bubbles: true,
			cancelable: true,
			clientX: x,
			clientY: y,
		} );
		Object.defineProperty( event, 'pointerId', { value: 1 } );
		layer.dispatchEvent( event );
	}

	it( 'ignores the pointer until the pen is on', () => {
		const { layer, changes } = mount();
		pointer( layer, 'pointerdown', 150, 80 );
		pointer( layer, 'pointermove', 160, 90 );
		expect( changes ).toEqual( [] );
	} );

	it( 'draws a stroke while the pen is on, then undoes and clears it', () => {
		const { layer, path, pen, changes } = mount();
		pen.start();
		expect( layer.classList.contains( 'is-drawing' ) ).toBe( true );
		pointer( layer, 'pointerdown', 150, 80 );
		pointer( layer, 'pointermove', 200, 100 );
		pointer( layer, 'pointerup', 200, 100 );
		pointer( layer, 'pointermove', 250, 120 );
		expect( pen.points() ).toHaveLength( 2 );
		expect( path.getAttribute( 'd' ) ).toBe( 'M25 30 L50 50' );
		pointer( layer, 'pointerdown', 120, 60 );
		expect( pen.points() ).toHaveLength( 3 );
		pen.undo();
		expect( pen.points() ).toHaveLength( 2 );
		pen.clear();
		expect( pen.points() ).toEqual( [] );
		expect( path.getAttribute( 'd' ) ).toBe( '' );
		expect( changes.length ).toBeGreaterThan( 3 );
		pen.stop();
		expect( layer.classList.contains( 'is-drawing' ) ).toBe( false );
	} );
} );
