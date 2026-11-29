export interface QuestionTypeOption {
	value: string;
	label: string;
}

export const QUESTION_TYPE_GROUPS: Array< [ string, string[] ] >;

export function groupQuestionTypes(
	options: QuestionTypeOption[]
): Array< [ string, QuestionTypeOption[] ] >;
