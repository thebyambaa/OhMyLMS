/** What a teacher's voice or video instruction is made of, as the editor holds it. */
export type InstructionKind = 'audio' | 'video';

/** A stored file: its id (a private journal asset or a media library attachment) and where to play it. */
export interface InstructionFile {
	id: number;
	url: string;
}

/** The editor's value. `recording` is empty until a file is chosen or recorded. */
export interface InstructionValue {
	kind: InstructionKind;
	recording: InstructionFile | null;
	captions: InstructionFile | null;
	transcript: string;
}

/** Field errors keyed `instruction`, `instruction.transcript`, `instruction.captions`. */
export type InstructionErrors = Record< string, string >;

/**
 * How the editor stores and finds files. The journal keeps them private; the question bank uses the media
 * library, where a teacher can also pick a file that is already there.
 */
export interface InstructionAdapter {
	/** Store a recording, a chosen file or a caption file. */
	upload: (
		file: Blob,
		kind: InstructionKind | 'captions',
		name: string
	) => Promise< InstructionFile >;
	/** Pick an existing file; absent when there is no library. */
	choose?: ( kind: InstructionKind ) => Promise< InstructionFile | null >;
}

/** Recording limits shared with the server (`OhMyLMS\Assessment\ResponseMedia`). */
export const INSTRUCTION_LIMITS = {
	audioBytes: 8388608,
	videoBytes: 67108864,
	seconds: 300,
	transcript: 5000,
	captionBytes: 262144,
} as const;
