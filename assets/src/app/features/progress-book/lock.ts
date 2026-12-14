import { createContext, useContext } from '@wordpress/element';

/**
 * What an embedding screen (the Studio) has fixed. Each field that is set is forced onto the progress book
 * query and its picker is hidden; the server still enforces the scope on every request.
 */
export interface ProgressBookLockValue {
	/** Scope id (`class:7`, `school:3`); `''` means the user's own scope. Hides the scope select. */
	scope?: string;
	/** Course id. Hides the course select. */
	course?: number;
	/** Class id of the roster. Hides the roster select. */
	classId?: number;
	/** Shown inside another screen: no saved views and no Share, since the address is not this page's. */
	embedded?: boolean;
}

/** No lock: the Content Hub progress book behaves as before. */
export const ProgressBookLock = createContext< ProgressBookLockValue >( {} );

/**
 * The lock of the surrounding screen.
 *
 * @return The lock, empty outside an embed.
 */
export function useProgressBookLock(): ProgressBookLockValue {
	return useContext( ProgressBookLock );
}
