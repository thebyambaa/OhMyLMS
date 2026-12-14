import { getCoverage } from './api';
import type { ProgressBookQuery } from './model';

const mockGet = vi.fn();
vi.mock( '../../lib/api', () => ( {
	get: ( ...args: unknown[] ) => mockGet( ...args ),
	post: vi.fn(),
	put: vi.fn(),
	del: vi.fn(),
} ) );

const query = {
	scope: 'school:244',
	course: 0,
	audience: 'all',
} as unknown as ProgressBookQuery;

// The body the coverage route really sends: learners is a number and totals an object.
const body = {
	learners: 6,
	days: 30,
	skills: [
		{
			id: 125,
			name: 'Fractions',
			assessed: 1,
			no_evidence: 5,
			recent: 1,
			proficient: 0,
			support: false,
		},
	],
	totals: { pairs: 18, assessed: 3, recent: 3, proficient: 0 },
	support: [],
	truncated: false,
};

describe( 'getCoverage', () => {
	it( 'accepts the response the route sends', async () => {
		mockGet.mockResolvedValue( body );
		await expect( getCoverage( query, 0 ) ).resolves.toEqual( body );
	} );

	it( 'rejects a response without the totals or the skill list', async () => {
		mockGet.mockResolvedValue( { ...body, totals: null } );
		await expect( getCoverage( query, 0 ) ).rejects.toThrow();
		mockGet.mockResolvedValue( { ...body, skills: 'none' } );
		await expect( getCoverage( query, 0 ) ).rejects.toThrow();
	} );
} );
