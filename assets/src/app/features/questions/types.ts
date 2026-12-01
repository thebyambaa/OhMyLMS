import type { InstructionValue } from '../instructions/public';

/** Lifecycle state of a question: archived wins over approved, otherwise draft. */
export type QuestionStatus = 'draft' | 'approved' | 'archived';

/** Difficulty bands the server accepts on writes and filters. */
export type Difficulty = 'easy' | 'standard' | 'challenge';

/** Status filter of the list; `active` means not archived. */
export type StatusFilter = 'active' | 'draft' | 'approved' | 'archived';

/** A user reference (`id` 0 and an empty name for an unknown user). */
export interface UserRef {
	id: number;
	name: string;
}

/** How often a question is used. */
export interface QuestionUsage {
	quizzes: number;
	responses: number;
}

/** Lifecycle fields shared by list rows and the editor view. */
export interface QuestionLifecycle {
	status: QuestionStatus;
	post_status: string;
	/** Latest version number; 0 before the first version. */
	version: number;
	current_version_id: number;
	approved_version_id: number;
	approved_is_current: boolean;
}

/** A list row of `GET /questions`. Rows never carry settings, options or answer keys. */
export interface QuestionSummary extends QuestionLifecycle {
	id: number;
	uuid: string;
	name: string;
	type: string;
	type_label: string;
	marks: number;
	bank_id: number;
	/** Stored difficulty; normally one of {@link Difficulty}. */
	difficulty: string;
	source: string;
	family_id: string;
	secure: boolean;
	skills: number[];
	usage: QuestionUsage;
	author: UserRef;
	/** RFC 3339 UTC time; empty when unset. */
	modified: string;
	permissions: {
		can_edit: boolean;
		can_approve: boolean;
		can_delete: boolean;
	};
}

/** Result of deleting one question: deleted, or archived because learners answered it. */
export interface DeleteResult {
	deleted: boolean;
	archived: boolean;
}

/** A question a bulk delete did not delete, and why. */
export interface BlockedDelete {
	id: number;
	code: string;
	message: string;
	quizzes: number[];
}

/** Result of `POST /questions/delete`. */
export interface BulkDeleteResult {
	results: { id: number; action: 'deleted' | 'archived' }[];
	skipped: BlockedDelete[];
}

/** A quiz offered when adding a question to a quiz. */
export interface QuizChoice {
	id: number;
	title: string;
	status: string;
	can_edit: boolean;
	question_count: number;
}

/** What the quiz placement routes return that adding a question needs. */
export interface QuizPlacement {
	revision: string;
	question_ids: number[];
	copied: { source_id: number; id: number }[];
}

/** Matching data of an option (`matching` type). */
export interface MatchingData {
	label?: string;
	image_url?: string;
}

/** One answer option of the editor view. */
export interface QuestionOption {
	id: number;
	answer: string;
	is_correct: boolean;
	order_number: number;
	image_id: number;
	image_url: string;
	matching_data: MatchingData | null;
}

/** Bank attributes of a question. */
export interface QuestionBankFields {
	bank_id: number;
	difficulty: string;
	source: string;
	family_id: string;
	secure: boolean;
}

/** A quiz that uses the question. */
export interface QuizRef {
	id: number;
	name: string;
	can_edit: boolean;
}

/** Type settings: an open object whose `type` is the question type. */
export type QuestionSettings = Record< string, unknown >;

/** Skills of one part of a question: the skill it assesses and skills it also draws on. */
export interface SkillRoles {
	primary: number;
	supporting: number[];
}

/** Skill map by part (`p1` for a question with one part, the part ids of multi-part questions). */
export type SkillMap = Record< string, SkillRoles >;

/** A skill as the skill catalogue lists it. */
export interface SkillRef {
	id: number;
	name: string;
	code: string;
}

/** A question bank the user can at least use. */
export interface BankRef {
	id: number;
	name: string;
}

/** The editor view of `GET /questions/{id}` and of every write. */
export interface QuestionDetail extends QuestionLifecycle {
	id: number;
	uuid: string;
	name: string;
	description: string;
	type: string;
	settings: QuestionSettings;
	options: QuestionOption[];
	/** Skill map by part. */
	skills: SkillMap;
	bank: QuestionBankFields;
	thumbnail_id: number;
	/** URL of the question image; empty for none. */
	thumbnail_url: string;
	video_id: number;
	/** URL of the question video; empty for none. */
	video_url: string;
	extension_settings: Record< string, unknown >;
	usage: QuestionUsage;
	quizzes: QuizRef[];
	permissions: {
		can_edit: boolean;
		can_approve: boolean;
		can_delete: boolean;
	};
	modified: string;
}

/** One saved version (`GET /questions/{id}/versions`). */
export interface QuestionVersion {
	id: number;
	version_no: number;
	created_at: string;
	created_by: UserRef;
	is_current: boolean;
	is_approved: boolean;
}

/** Content of one saved version (`GET /questions/{id}/versions/{version_id}`), for its editors. */
export interface QuestionVersionContent {
	id: number;
	version_no: number;
	name: string;
	/** Statement as stored (HTML). */
	description: string;
	type: string;
	settings: QuestionSettings;
	options: { answer: string; is_correct: boolean }[];
	/** UTC `Y-m-d H:i:s` as stored; empty when unknown. */
	created_at: string;
}

/** A registered question type (`GET /questions/types`). */
export interface QuestionType {
	id: string;
	label: string;
	/** The type's `editor.format`, for example `ohmylms-options`, or `null`. */
	format: string | null;
	answers: 'options' | 'text' | null;
	manual: boolean;
	snapshot: boolean;
	builtin: boolean;
}

/** Filters of the question list. Empty strings mean "any". */
export interface QuestionListQuery {
	page: number;
	search: string;
	type: string;
	difficulty: string;
	status: StatusFilter;
	/** Content Bank folder ID as text, or `''` for every folder. */
	folder?: string;
	/** Content Bank tag ID as text, or `''` for every tag. */
	tag?: string;
}

/** An option as the server accepts it. */
export interface OptionInput {
	id?: number;
	answer: string;
	is_correct: boolean;
	order_number: number;
	image_id?: number;
	matching_data?: MatchingData;
}

/** Bank attributes as the server accepts them; only the keys sent change. */
export interface BankInput {
	bank_id?: number;
	difficulty?: string;
	source?: string;
	secure?: boolean;
}

/** Body of `POST /questions`. */
export interface QuestionCreateInput {
	name: string;
	description?: string;
	settings: QuestionSettings;
	options?: OptionInput[];
	bank?: BankInput;
	skills?: SkillMap;
	thumbnail_id?: number;
	video_id?: number;
	extension_settings?: ExtensionValues;
}

/** Body of `PATCH /questions/{id}`: only changed fields, plus the `modified` of the last read. */
export interface QuestionUpdateInput {
	base_modified: string;
	name?: string;
	description?: string;
	settings?: QuestionSettings;
	options?: OptionInput[];
	bank?: BankInput;
	skills?: SkillMap;
	thumbnail_id?: number;
	video_id?: number;
	/** Only the namespaces that changed; each one replaces its stored object. */
	extension_settings?: ExtensionValues;
}

/** Values of registered question extension settings, by settings ID (the namespace). */
export type ExtensionValues = Record< string, Record< string, unknown > >;

/** One performance level of a rubric criterion. */
export interface RubricLevel {
	points: number;
	description: string;
}

/** A criterion of the marking rubric of short and long text questions (`settings.rubric`). */
export interface RubricCriterion {
	id: string;
	title: string;
	description: string;
	points: number;
	levels: RubricLevel[];
}

/** A rubric level being edited; points stay text until saved. */
export interface RubricLevelForm {
	key: string;
	points: string;
	description: string;
}

/** A rubric criterion being edited. `key` is a stable React key. */
export interface RubricCriterionForm {
	key: string;
	id: string;
	title: string;
	description: string;
	points: string;
	levels: RubricLevelForm[];
}

/** An option being edited. `key` is a stable React key; `id` is 0 for a new option. */
export interface FormOption {
	key: string;
	id: number;
	answer: string;
	is_correct: boolean;
	image_id: number;
	/** URL of the option image, for display; the server derives it from `image_id`. */
	image_url: string;
	matching: MatchingData | null;
}

/** An image or video of the question: its attachment id and, for display, its URL. */
export interface FormMedia {
	id: number;
	url: string;
}

/** The editor state. Points stay a string until the form is validated. */
export interface FormState {
	name: string;
	description: string;
	points: string;
	difficulty: string;
	settings: QuestionSettings;
	options: FormOption[];
	bankId: number;
	source: string;
	secure: boolean;
	image: FormMedia;
	video: FormMedia;
	skills: SkillMap;
	/** Marking rubric of short and long text questions; empty for other types. */
	rubric: RubricCriterionForm[];
	/** Voice or video instruction shown above the question. */
	instruction: InstructionValue;
	/** Extension settings by namespace. */
	extension: ExtensionValues;
}

/** Field errors keyed by field name (`name`, `points`, `options`, `options.2.label`, …). */
export type FormErrors = Record< string, string >;
