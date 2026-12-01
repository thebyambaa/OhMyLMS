/**
 * Write the built-in shape files to assets/shapes/ from assets/src/features/question-editor/shapes.mjs.
 *
 *   node tools/build-shapes.mjs          # write the files
 *   node tools/build-shapes.mjs --check  # fail when the files differ from the catalogue
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { allShapeFiles } from '../assets/src/features/question-editor/shapes.mjs';

const ROOT = path.resolve(
	path.dirname( fileURLToPath( import.meta.url ) ),
	'..'
);
const FOLDER = path.join( ROOT, 'assets', 'shapes' );
const check = process.argv.includes( '--check' );
const wanted = new Map( allShapeFiles() );
const problems = [];

fs.mkdirSync( FOLDER, { recursive: true } );
for ( const [ name, svg ] of wanted ) {
	const file = path.join( FOLDER, name );
	// Git may check files out with Windows line endings; the drawing is what matters.
	const current = fs.existsSync( file )
		? fs.readFileSync( file, 'utf8' ).replace( /\r\n/g, '\n' )
		: null;
	if ( current === svg ) {
		continue;
	}
	if ( check ) {
		problems.push(
			`${ name } is ${ current === null ? 'missing' : 'out of date' }`
		);
	} else {
		fs.writeFileSync( file, svg );
	}
}
for ( const name of fs.readdirSync( FOLDER ) ) {
	if ( name.endsWith( '.svg' ) && ! wanted.has( name ) ) {
		if ( check ) {
			problems.push( `${ name } is not in the catalogue` );
		} else {
			fs.unlinkSync( path.join( FOLDER, name ) );
		}
	}
}
if ( problems.length ) {
	process.stderr.write(
		`${ problems.join( '\n' ) }\nRun node tools/build-shapes.mjs\n`
	);
	process.exit( 1 );
}
process.stdout.write(
	`${ check ? 'Checked' : 'Wrote' } ${ wanted.size } shape files.\n`
);
